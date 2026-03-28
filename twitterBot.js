require('dotenv').config()
const axios = require('axios')
const cheerio = require('cheerio')
const { TwitterApi } = require('twitter-api-v2')
const fs = require('fs')
const http = require('http')

http.createServer((req, res) => res.end('Bot is running!')).listen(process.env.PORT || 3000)

const twitterClient = new TwitterApi({
  appKey: process.env.TWITTER_CONSUMER_KEY,
  appSecret: process.env.TWITTER_CONSUMER_SECRET,
  accessToken: process.env.TWITTER_ACCESS_TOKEN,
  accessSecret: process.env.TWITTER_ACCESS_SECRET,
})

let BOT_ACTIVE = true

const STATE_FILE = 'state.json'

function loadState() {
  if (fs.existsSync(STATE_FILE)) {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))
  }
  return {
    wickets: null,
    score: null,
    overs: null,
    batsman1: null,
    batsman2: null,
    bowler: null,
    lastOver: null,
    team1: null,
    team2: null,
  }
}

function saveState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state))
}

function buildHashtags(team1, team2) {
  return `#IPL2026 #${team1}vs${team2} #${team1} #${team2}`
}

function buildWicketTweet(data) {
  return `🚨 WICKET! ${data.batsman1} OUT!\n${data.score} in ${data.overs} overs\nBowled by ${data.bowler} 🏏\n${buildHashtags(data.team1, data.team2)}`
}

function buildSixTweet(data) {
  return `💥 SIX! ${data.batsman1} hits it out of the park!\n${data.score} in ${data.overs} overs 🚀\n${buildHashtags(data.team1, data.team2)}`
}

function buildFourTweet(data) {
  return `🏏 FOUR! ${data.batsman1} drives it to the boundary!\n${data.score} in ${data.overs} overs\n${buildHashtags(data.team1, data.team2)}`
}

function buildEndOfOverTweet(data) {
  return `📊 End of Over ${data.lastOver}\n${data.team1}: ${data.score}\n${data.batsman1} & ${data.batsman2} at the crease\nBowler: ${data.bowler}\n${buildHashtags(data.team1, data.team2)}`
}

function buildMilestoneTweet(data, milestone) {
  return `🌟 ${milestone}! ${data.batsman1} brings up a brilliant ${milestone}!\n${data.score} in ${data.overs} overs\n${buildHashtags(data.team1, data.team2)}`
}

async function postTweet(text) {
  try {
    await twitterClient.v2.tweet(text)
    console.log('Tweeted:', text)
  } catch (err) {
    console.error('Tweet failed:', err.message)
  }
}

async function scrapeScore() {
  try {
    const { data } = await axios.get(process.env.CRICBUZZ_MATCH_URL, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      }
    })

    const $ = cheerio.load(data)

    const score = $('.cb-lv-scrs-well').first().text().trim()
    const overs = $('.cb-lv-scrs-well-live').first().text().trim()
    const batsmen = $('.cb-lv-bat-scard')
    const batsman1 = batsmen.eq(0).text().trim()
    const batsman2 = batsmen.eq(1).text().trim()
    const bowler = $('.cb-lv-bowl-scard').first().text().trim()
    const teams = $('.cb-nav-subhdr .cb-font-16')
    const team1 = teams.eq(0).text().trim()
    const team2 = teams.eq(1).text().trim()

    console.log('Score:', score)
    console.log('Overs:', overs)
    console.log('Team1:', team1, 'Team2:', team2)

    return { score, overs, batsman1, batsman2, bowler, team1, team2 }

  } catch (err) {
    console.error('Scraping failed:', err.message)
    return null
  }
}

function parseWickets(score) {
  if (!score) return 0
  const match = score.match(/\/(\d+)/)
  return match ? parseInt(match[1]) : 0
}

function parseRuns(score) {
  if (!score) return 0
  const match = score.match(/^(\d+)/)
  return match ? parseInt(match[1]) : 0
}

function parseOvers(overs) {
  if (!overs) return 0
  const match = overs.match(/(\d+)\.(\d+)/)
  return match ? parseFloat(`${match[1]}.${match[2]}`) : 0
}

async function main() {
  console.log('Bot started...')

  let prevState = loadState()

  setInterval(async () => {
    if (!BOT_ACTIVE) return

    const current = await scrapeScore()
    if (!current || !current.score) return

    const prevWickets = parseWickets(prevState.score)
    const currWickets = parseWickets(current.score)
    const prevRuns = parseRuns(prevState.score)
    const currRuns = parseRuns(current.score)
    const prevOvers = parseOvers(prevState.overs)
    const currOvers = parseOvers(current.overs)

    if (prevState.score !== null) {
      if (currWickets > prevWickets) {
        await postTweet(buildWicketTweet({ ...current }))
      }

      const runDiff = currRuns - prevRuns
      if (runDiff === 6) {
        await postTweet(buildSixTweet({ ...current }))
      } else if (runDiff === 4) {
        await postTweet(buildFourTweet({ ...current }))
      }

      const prevOver = Math.floor(prevOvers)
      const currOver = Math.floor(currOvers)
      if (currOver > prevOver) {
        await postTweet(buildEndOfOverTweet({ ...current, lastOver: prevOver + 1 }))
      }
    }

    prevState = { ...current }
    saveState(prevState)

  }, 5000)
}

main()

module.exports = { BOT_ACTIVE, setBotActive: (val) => { BOT_ACTIVE = val } }
