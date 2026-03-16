require('dotenv').config()
const axios = require('axios')
const cheerio = require('cheerio')
const { TwitterApi } = require('twitter-api-v2')
const fs = require('fs')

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

async function scrapeScore(page) {
  try {
    await page.reload({ waitUntil: 'networkidle2' })
    const data = await page.evaluate(() => {
      const scoreEl = document.querySelector('.cb-lv-scrs-well')
      const oversEl = document.querySelector('.cb-lv-scrs-well-live')
      const batsmen = document.querySelectorAll('.cb-lv-bat-scard')
      const bowlerEl = document.querySelector('.cb-lv-bowl-scard')
      const teamsEl = document.querySelectorAll('.cb-nav-subhdr .cb-font-16')

      return {
        score: scoreEl ? scoreEl.innerText.trim() : null,
        overs: oversEl ? oversEl.innerText.trim() : null,
        batsman1: batsmen[0] ? batsmen[0].innerText.trim() : null,
        batsman2: batsmen[1] ? batsmen[1].innerText.trim() : null,
        bowler: bowlerEl ? bowlerEl.innerText.trim() : null,
        team1: teamsEl[0] ? teamsEl[0].innerText.trim() : null,
        team2: teamsEl[1] ? teamsEl[1].innerText.trim() : null,
      }
    })
    return data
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
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] })
  const page = await browser.newPage()
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36')
  await page.goto(process.env.CRICBUZZ_MATCH_URL, { waitUntil: 'networkidle2' })

  let prevState = loadState()

  setInterval(async () => {
    if (!BOT_ACTIVE) return

    const current = await scrapeScore(page)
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
