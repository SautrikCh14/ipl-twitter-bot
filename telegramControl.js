require('dotenv').config()
const { Telegraf } = require('telegraf')
const { setBotActive } = require('./twitterBot')

const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN)
const ADMIN_ID = parseInt(process.env.ADMIN_TELEGRAM_ID)

function isAdmin(ctx) {
  return ctx.from.id === ADMIN_ID
}

bot.command('start', (ctx) => {
  if (!isAdmin(ctx)) return ctx.reply('❌ Unauthorized')
  ctx.reply('👋 Welcome! Use /startbot or /stopbot to control the Twitter bot.')
})

bot.command('startbot', (ctx) => {
  if (!isAdmin(ctx)) return ctx.reply('❌ Unauthorized')
  setBotActive(true)
  ctx.reply('✅ Twitter bot started!')
})

bot.command('stopbot', (ctx) => {
  if (!isAdmin(ctx)) return ctx.reply('❌ Unauthorized')
  setBotActive(false)
  ctx.reply('🛑 Twitter bot stopped!')
})

bot.command('status', (ctx) => {
  if (!isAdmin(ctx)) return ctx.reply('❌ Unauthorized')
  const { BOT_ACTIVE } = require('./twitterBot')
  ctx.reply(BOT_ACTIVE ? '🟢 Twitter bot is running' : '🔴 Twitter bot is stopped')
})

bot.launch()
