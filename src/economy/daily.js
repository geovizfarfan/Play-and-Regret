/**
 * src/economy/daily.js
 * ─────────────────────────────────────────────────────────────────────────────
 * DAILY STREAK SYSTEM + REGRET MECHANIC
 * Commands: !daily / /daily, !cleanse / /cleanse, !confess / /confess
 * ─────────────────────────────────────────────────────────────────────────────
 */

const { EmbedBuilder } = require('discord.js');
const { economy } = require('../utils/database');
const guildEconomy = require('../utils/guildEconomy');

const CURRENCY = 'sins';
const CLEANSE_COOLDOWN_MS = 12 * 3_600_000;
const CONFESS_COOLDOWN_MS =  6 * 3_600_000;
// A /confess "disaster" costs this share of the member's balance — it used to
// wipe the whole balance, which could erase tens of thousands of sins in one roll.
const CONFESS_DISASTER_LOSS_PCT = 0.25;

// ─── STREAK MESSAGE POOLS ─────────────────────────────────────────────────────
// Indexed by tier. Pick random from matching tier.

const STREAK_MESSAGES = {
  // Day 1
  1: [
    (s, a, r) => `day 1. already making bad choices. welcome. <a:pepeclownwave84:1495665629649436672> <a:pray:1495665631775817778>`,
    (s, a, r) => `you started something. congrats. it won't end well.`,
    (s, a, r) => `day one and you're already here. embarrassing. 😐`,
    (s, a, r) => `day 1 already? who told you about this <a:pray:1495665631775817778>`,
    (s, a, r) => `you showed up. that's… something. the regret starts now.`,
    (s, a, r) => `first day. fresh slate. you'll ruin it.`,
    (s, a, r) => `oh great. another one. <a:hmmdevil:1495665623219306647>`,
    (s, a, r) => `you really said "let me log into this" <a:pray:1495665631775817778>`,
    (s, a, r) => `welcome to your downfall. day 1.`,
    (s, a, r) => `the beginning of something deeply regrettable. <a:pray:1495665631775817778>`,
  ],

  // Days 2–4
  3: [
    (s, a, r) => `day ${s}. you came back. interesting decision. 😐`,
    (s, a, r) => `you're forming a habit. that's bad. <a:pepeclownwave84:1495665629649436672>`,
    (s, a, r) => `day ${s}. you didn't learn from day 1. noted.`,
    (s, a, r) => `3 days in and already committed to the bit. <a:pray:1495665631775817778>`,
    (s, a, r) => `you returned. boldly. wrongly. <a:hmmdevil:1495665623219306647>`,
    (s, a, r) => `day ${s}. the regret is compounding.`,
    (s, a, r) => `back again huh. who let you back in. <a:pray:1495665631775817778>`,
    (s, a, r) => `day ${s} and already slightly too committed.`,
    (s, a, r) => `you didn't stop after day 1. your fault. <a:pepeclownwave84:1495665629649436672>`,
    (s, a, r) => `okay you're consistent. unfortunately.`,
  ],

  // Days 5–6
  5: [
    (s, a, r) => `day ${s}… you're consistent at making bad choices <a:hmmdevil:1495665623219306647> this is getting sad.`,
    (s, a, r) => `5 days. you didn't stop. no one's surprised. <a:pray:1495665631775817778>`,
    (s, a, r) => `day ${s}. the habit is locked in now. accept it.`,
    (s, a, r) => `you've been here every day this week. <a:pepeclownwave84:1495665629649436672>`,
    (s, a, r) => `5 days of bad decisions and counting. 😬`,
    (s, a, r) => `day ${s}. we should talk. but we won't. <a:hmmdevil:1495665623219306647>`,
    (s, a, r) => `you're really doing this every day huh. <a:pray:1495665631775817778>`,
    (s, a, r) => `day ${s}. your regret is becoming a personality trait.`,
    (s, a, r) => `honestly… I'm proud of you. day ${s} 😌 just kidding. this is pathetic. <a:hmmdevil:1495665623219306647>`,
    (s, a, r) => `5+ days in. it's a lifestyle now. a bad one.`,
  ],

  // Days 7–13
  7: [
    (s, a, r) => `day ${s}. weekly disappointment unlocked <a:1stplace:1487504691880263791><a:pray:1495665631775817778>`,
    (s, a, r) => `a whole week. of this. voluntary. 😐`,
    (s, a, r) => `day ${s}. you've completed one full week of bad decisions. <a:confetti:1495667283870089307> (this isn't a good thing)`,
    (s, a, r) => `YOU CAME BACK??? DAY ${s}??? <a:pray:1495665631775817778> at this point I respect the delusion.`,
    (s, a, r) => `day ${s}. seven days in and somehow not embarrassed. 🩸`,
    (s, a, r) => `week one done. you need to go outside. <a:hmmdevil:1495665623219306647>`,
    (s, a, r) => `day ${s}. this is your routine now. that says everything. <a:pray:1495665631775817778>`,
    (s, a, r) => `7 days. 7 bad decisions. beautiful consistency.`,
    (s, a, r) => `day ${s}. blink twice if you need help. <a:pepeclownwave84:1495665629649436672>`,
    (s, a, r) => `you hit a week. we're logging this. 😬`,
    (s, a, r) => `day ${s}. your friends would be concerned.`,
    (s, a, r) => `one week of choosing regret over everything else. iconic. <a:hmmdevil:1495665623219306647>`,
  ],

  // Days 14–29
  14: [
    (s, a, r) => `day ${s} of logging in like this matters <a:pepeclownwave84:1495665629649436672> blink twice if you need help.`,
    (s, a, r) => `two weeks. this is a lifestyle now. a terrible one. 🩸`,
    (s, a, r) => `day ${s}. you should explain this to someone in person. <a:pray:1495665631775817778>`,
    (s, a, r) => `14+ days. the regret isn't stopping you. <a:hmmdevil:1495665623219306647>`,
    (s, a, r) => `day ${s}. two weeks in and you're still here. unbelievable.`,
    (s, a, r) => `honestly I respect the commitment. I don't respect the decision. <a:pepeclownwave84:1495665629649436672>`,
    (s, a, r) => `day ${s}. you woke up and chose this. again. 😐`,
    (s, a, r) => `two weeks of voluntary bad decisions. <a:pray:1495665631775817778>`,
    (s, a, r) => `day ${s}. this isn't a game anymore. it's a pattern. <a:hmmdevil:1495665623219306647>`,
    (s, a, r) => `you're too deep to stop now. we both know it. 🩸`,
    (s, a, r) => `day ${s}. the audacity is actually impressive.`,
    (s, a, r) => `14 days in. your regret has a mortgage now. <a:pray:1495665631775817778>`,
  ],

  // Days 30–49
  30: [
    (s, a, r) => `day ${s}. this isn't a streak, it's a cry for help <a:purplefire:1479219348353716415> go outside. seriously.`,
    (s, a, r) => `30 days. you need help. <a:pray:1495665631775817778>`,
    (s, a, r) => `day ${s}. a full month of this. voluntary. <a:hmmdevil:1495665623219306647>`,
    (s, a, r) => `one month of bad decisions. you're committed to the bit. <a:pepeclownwave84:1495665629649436672>`,
    (s, a, r) => `day ${s}. 30+ days and the regret just keeps growing. <a:pray:1495665631775817778>`,
    (s, a, r) => `you've been doing this for a month. I'm concerned. 🩸`,
    (s, a, r) => `day ${s}. this is your personality now. not in a good way.`,
    (s, a, r) => `30 days in. who are you outside of this? 😐`,
    (s, a, r) => `day ${s}. a whole month. we should notify someone. 😬`,
    (s, a, r) => `month one complete. it only gets worse from here. <a:hmmdevil:1495665623219306647>`,
    (s, a, r) => `day ${s}. you said "one more day" 30 times. <a:pray:1495665631775817778>`,
    (s, a, r) => `30+ days. this is documented now.`,
  ],

  // Days 50–99
  50: [
    (s, a, r) => `day ${s}. we should notify someone. <a:pray:1495665631775817778>`,
    (s, a, r) => `50 days. FIFTY. <a:hmmdevil:1495665623219306647> this is not normal.`,
    (s, a, r) => `day ${s}. you're not stopping are you. 🩸`,
    (s, a, r) => `50 days of choosing regret every single morning. <a:pepeclownwave84:1495665629649436672>`,
    (s, a, r) => `day ${s}. I can't tell if you're okay. <a:pray:1495665631775817778>`,
    (s, a, r) => `50+ days. you've passed the point of no return. <a:hmmdevil:1495665623219306647>`,
    (s, a, r) => `day ${s}. we're logging this for research purposes.`,
    (s, a, r) => `fifty days. your regret has its own zip code now. <a:pray:1495665631775817778>`,
    (s, a, r) => `day ${s}. this says a lot about you. none of it good. 😐`,
    (s, a, r) => `50 days in. you've become the warning label. <a:pepeclownwave84:1495665629649436672>`,
  ],

  // Days 100+
  100: [
    (s, a, r) => `day ${s}. this is not a game anymore. <a:pray:1495665631775817778>`,
    (s, a, r) => `100 days. ONE HUNDRED. <a:hmmdevil:1495665623219306647>🩸 you need to talk to someone.`,
    (s, a, r) => `day ${s}. you are the cautionary tale now. <a:pray:1495665631775817778>`,
    (s, a, r) => `100 days of voluntary suffering. no notes. 😬`,
    (s, a, r) => `day ${s}. we're genuinely concerned. actually. 🩸`,
    (s, a, r) => `100+ days. your regret could fill a swimming pool. <a:hmmdevil:1495665623219306647>`,
    (s, a, r) => `day ${s}. you've transcended embarrassment. you ARE the embarrassment. <a:pray:1495665631775817778>`,
    (s, a, r) => `hundred days in. this is your legacy now. unfortunately.`,
    (s, a, r) => `day ${s}. I don't even have words. just. regret. 😐`,
    (s, a, r) => `100 days. the system should've stopped you. it didn't. <a:pray:1495665631775817778>`,
  ],
};

// ─── RARE CHAOS EVENTS (1% chance) ──────────────────────────────────────────
const RARE_EVENTS = [
  (s, a) => ({ extra: 2000, msg: `🎰 **JACKPOT UNLOCKED** <a:pray:1495665631775817778> the system glitched in your favor. **+2000 ${CURRENCY}** <a:SINS:1522338223613804724>` }),
  (s, a) => ({ extra: 750,  msg: `<a:pray:1495665631775817778> you were supposed to get nothing. we changed our mind. **+750 ${CURRENCY}** <a:SINS:1522338223613804724>` }),
  (s, a) => ({ extra: 500,  msg: `<a:hmmdevil:1495665623219306647> **CHAOS BONUS** the system glitched in your favor. temporarily. **+${a + 500} ${CURRENCY}** <a:SINS:1522338223613804724>` }),
  (s, a) => ({ extra: -100, msg: `<a:pray:1495665631775817778> **BETRAYAL EVENT** we took 100 sins back. you weren't using them wisely. **-100 ${CURRENCY}** <a:SINS:1522338223613804724>` }),
  (s, a) => ({ extra: 0,    msg: `<a:pepeclownwave84:1495665629649436672> **NULL EVENT** nothing happened. shocking, honestly.` }),
  (s, a) => ({ extra: 300,  msg: `🩸 **CURSED BONUS** you got sins. it feels like it should cost something. it doesn't. **+${a + 300} ${CURRENCY}** <a:SINS:1522338223613804724>` }),
];

// ─── STREAK EMOJIS ────────────────────────────────────────────────────────────
function getStreakEmoji(streak) {
  if (streak >= 100) return '☠️<a:pray:1495665631775817778><a:hmmdevil:1495665623219306647>🩸';
  if (streak >= 50)  return '<a:hmmdevil:1495665623219306647>🩸<a:pray:1495665631775817778>';
  if (streak >= 30)  return '🩸<a:pray:1495665631775817778>';
  if (streak >= 14)  return '<a:purplefire:1479219348353716415><a:hmmdevil:1495665623219306647>';
  if (streak >= 7)   return '<a:dice_roll:1507764402013868154><a:purplefire:1479219348353716415>';
  if (streak >= 3)   return '😬<a:purplefire:1479219348353716415>';
  return '<a:pepeclownwave84:1495665629649436672>';
}

// ─── PICK MESSAGE FOR STREAK ──────────────────────────────────────────────────
function pickDailyMessage(streak, amount) {
  const tiers  = [100, 50, 30, 14, 7, 5, 3, 1];
  const tier   = tiers.find(t => streak >= t) || 1;
  const pool   = STREAK_MESSAGES[tier] || STREAK_MESSAGES[1];
  const fn     = pool[Math.floor(Math.random() * pool.length)];
  return fn(streak, amount);
}

// ─── CLEANSE RESPONSE POOLS ───────────────────────────────────────────────────
const CLEANSE_SUCCESS = [
  (removed, cost) => `you tried to fix yourself… it almost worked 😐\n**-${removed.toLocaleString()} regret** <a:pray:1495665631775817778> | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> <a:hmmdevil:1495665623219306647>`,
  (removed, cost) => `the cleanse worked. this time. don't expect it to last. **-${removed.toLocaleString()} regret** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724>`,
  (removed, cost) => `you removed some regret. it'll come back. <a:hmmdevil:1495665623219306647> **-${removed.toLocaleString()} regret** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724>`,
  (removed, cost) => `okay it worked. somehow. **-${removed.toLocaleString()} regret** <a:pray:1495665631775817778> | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724>`,
  (removed, cost) => `cleanse successful. temporarily. **-${removed.toLocaleString()} regret** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> 😐`,
  (removed, cost) => `you fixed something. enjoy it before you ruin it again. **-${removed.toLocaleString()} regret** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> <a:pepeclownwave84:1495665629649436672>`,
  (removed, cost) => `the regret left. briefly. **-${removed.toLocaleString()} regret** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> <a:pray:1495665631775817778>`,
];
const CLEANSE_WEAK = [
  (removed, cost) => `that did… basically nothing <a:pray:1495665631775817778>\n**-${removed.toLocaleString()} regret** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724>`,
  (removed, cost) => `minor improvement. barely noticeable. **-${removed.toLocaleString()} regret** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> 😐`,
  (removed, cost) => `you paid ${cost} sins for ${removed} regret removed. I'm not doing that math for you. **-${removed.toLocaleString()} regret** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724>`,
  (removed, cost) => `weak cleanse. you deserved better. you didn't get it. **-${removed.toLocaleString()} regret** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> <a:pepeclownwave84:1495665629649436672>`,
  (removed, cost) => `that barely scratched the surface. **-${removed.toLocaleString()} regret** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> <a:pray:1495665631775817778>`,
];
const CLEANSE_FAIL = [
  (cost) => `you really thought that would work? <a:pepeclownwave84:1495665629649436672>\n**regret unchanged** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> <a:hmmdevil:1495665623219306647>`,
  (cost) => `the cleanse failed. you still paid. <a:pray:1495665631775817778> **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> | regret laughed at you.`,
  (cost) => `nothing happened to your regret. you still lost ${cost} sins. **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> 😐`,
  (cost) => `clean attempt. dirty result. **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> | regret unchanged <a:hmmdevil:1495665623219306647>`,
  (cost) => `the system rejected your cleanse. kept your sins anyway. <a:pray:1495665631775817778> **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724>`,
  (cost) => `failed. obviously. **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> | regret is fine. you're not. <a:pepeclownwave84:1495665629649436672>`,
];
const CLEANSE_BACKFIRE = [
  (gained, cost) => `you made it worse. impressive <a:hmmdevil:1495665623219306647>\n**+${gained.toLocaleString()} regret** <a:pray:1495665631775817778> | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724>`,
  (gained, cost) => `the cleanse backfired. it added regret. of course it did. **+${gained.toLocaleString()} regret** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> <a:hmmdevil:1495665623219306647>`,
  (gained, cost) => `you tried to cleanse and made it worse. <a:pray:1495665631775817778> **+${gained.toLocaleString()} regret** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724>`,
  (gained, cost) => `congratulations on making everything worse. **+${gained.toLocaleString()} regret** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> 🩸`,
  (gained, cost) => `the regret fought back. and won. **+${gained.toLocaleString()} regret** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> <a:hmmdevil:1495665623219306647>`,
  (gained, cost) => `you pushed it and it pushed back harder. **+${gained.toLocaleString()} regret** | **-${cost} ${CURRENCY}** <a:SINS:1522338223613804724> <a:pray:1495665631775817778>`,
];

// ─── CONFESS RESPONSE POOLS ───────────────────────────────────────────────────
const CONFESS_JACKPOT = [
  (sins, reg) => `you admitted everything… and got rewarded?? <a:pray:1495665631775817778>\n**+${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> <a:hmmdevil:1495665623219306647> | **-${reg.toLocaleString()} regret**`,
  (sins, reg) => `the universe felt bad for you. temporarily. **+${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **-${reg.toLocaleString()} regret** 🎰`,
  (sins, reg) => `jackpot confess. rare. you don't deserve it. **+${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **-${reg.toLocaleString()} regret** <a:hmmdevil:1495665623219306647>`,
];
const CONFESS_TRADE = [
  (sins, reg) => `you dumped your guilt onto someone else <a:hmmdevil:1495665623219306647>\n**+${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **-${reg.toLocaleString()} regret**`,
  (sins, reg) => `fair trade. sort of. **+${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **-${reg.toLocaleString()} regret** 😐`,
  (sins, reg) => `regret converted to sins. don't ask how. **+${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **-${reg.toLocaleString()} regret** <a:pray:1495665631775817778>`,
  (sins, reg) => `you confessed. something shifted. **+${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **-${reg.toLocaleString()} regret** <a:hmmdevil:1495665623219306647>`,
  (sins, reg) => `guilt traded. profit made. briefly. **+${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **-${reg.toLocaleString()} regret** <a:pepeclownwave84:1495665629649436672>`,
];
const CONFESS_NEUTRAL = [
  (sins, reg) => `that changed… something. not sure what <a:pepeclownwave84:1495665629649436672>\n**+${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **+${reg.toLocaleString()} regret**`,
  (sins, reg) => `weird swap. nothing useful happened. **+${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **+${reg.toLocaleString()} regret** 😐`,
  (sins, reg) => `you got sins AND more regret. congrats? **+${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **+${reg.toLocaleString()} regret** <a:pray:1495665631775817778>`,
  (sins, reg) => `the system is confused. so are you. **+${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **+${reg.toLocaleString()} regret** <a:pepeclownwave84:1495665629649436672>`,
];
const CONFESS_PUNISHMENT = [
  (sins, reg) => `you should've kept that to yourself <a:pray:1495665631775817778>\n**-${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **+${reg.toLocaleString()} regret**`,
  (sins, reg) => `confessing made it worse. naturally. **-${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **+${reg.toLocaleString()} regret** <a:hmmdevil:1495665623219306647>`,
  (sins, reg) => `the confession backfired. you lost sins AND gained regret. **-${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **+${reg.toLocaleString()} regret** <a:pray:1495665631775817778>`,
  (sins, reg) => `you told the truth. the truth punished you. **-${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **+${reg.toLocaleString()} regret** 😐`,
  (sins, reg) => `bad confession. worse outcome. **-${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724> | **+${reg.toLocaleString()} regret** <a:pepeclownwave84:1495665629649436672>`,
];
// Each takes the sins actually lost (0 if the member had none to lose).
const disasterLoss = (sins) => sins > 0 ? `**-${sins.toLocaleString()} ${CURRENCY}** <a:SINS:1522338223613804724>` : `**no ${CURRENCY} to lose**`;
const CONFESS_DISASTER = [
  (sins) => `you confessed… loudly. everyone heard <a:hmmdevil:1495665623219306647>\n${disasterLoss(sins)} <a:pray:1495665631775817778> | **+1000 regret**`,
  (sins) => `full disaster. everything went wrong. 🩸 ${disasterLoss(sins)} | **+1000 regret**`,
  (sins) => `you pushed your luck. luck said no. ${disasterLoss(sins)} <a:pray:1495665631775817778> | **+1000 regret** <a:hmmdevil:1495665623219306647>`,
  (sins) => `the confession destroyed you. that's on you. ${disasterLoss(sins)} | **+1000 regret** 🩸`,
  (sins) => `catastrophic confess. you had a good run. <a:pray:1495665631775817778> ${disasterLoss(sins)} | **+1000 regret**`,
];

const pick = arr => arr[Math.floor(Math.random() * arr.length)];

// ─── DAILY COMMAND ────────────────────────────────────────────────────────────
async function handleDaily(guildId, userId, username, replyFn) {
  await economy.getUser(userId, username);
  const result = await economy.claimDaily(userId);

  if (!result.success && result.reason === 'cooldown') {
    return replyFn({
      embeds: [new EmbedBuilder()
        .setColor('#2B0057')
        .setDescription(`<a:RojasClock:1511506715453947904> not yet. come back in **${result.hours}h ${result.minutes}m**. <a:pray:1495665631775817778>`)
      ]
    });
  }

  const { amount, streak } = result;
  await guildEconomy.addFunds(guildId, userId, username, amount, 'Daily reward');
  const emoji = '<:sinners:1563284223547281459>';

  // 1% rare chaos event
  const isRare = Math.random() < 0.01;
  let extraSins = 0;
  let rareMsg = null;

  if (isRare) {
    const event = pick(RARE_EVENTS)(streak, amount);
    extraSins   = event.extra || 0;
    rareMsg     = event.msg;

    if (extraSins !== 0) await guildEconomy.addFunds(guildId, userId, username, extraSins, 'Daily rare event');
  }

  const mainMsg = pickDailyMessage(streak, amount + Math.max(0, extraSins));
  const total   = amount + extraSins;
  const nextTs  = Math.floor(Date.now() / 1000) + 24 * 3600;
  const embed = new EmbedBuilder()
    .setColor('#D8B4FE')
    .setTitle(`${emoji} +${total.toLocaleString()} sins <a:SINS:1522338223613804724>`)
    .setDescription(rareMsg ? `${mainMsg}\n\n🚨 **RARE EVENT:** ${rareMsg}` : mainMsg)
    .addFields(
      { name: '<a:purplefire:1479219348353716415> Streak', value: `Day ${streak}`, inline: true },
      { name: '<a:RojasClock:1511506715453947904> Next claim', value: `<t:${nextTs}:f> (<t:${nextTs}:R>)`, inline: true },
    )
    .setFooter({ text: 'use /cleanse to attempt to fix yourself. it probably won\'t work.' });

  return replyFn({ embeds: [embed] });
}

// ─── RESULT TEXT HELPERS (cleanse / confess) ─────────────────────────────────
// The embed title carries the numbers, so strip them from the joke text.
function cleanResultText(text, stripSins) {
  let t = String(text)
    .replace(/\*\*[+-][\d,]+ regret\*\*(?: <a:\w+:\d+>)?/g, '')
    .replace(/\*\*regret unchanged\*\*(?: <a:\w+:\d+>)?/g, '');
  if (stripSins) {
    t = t.replace(/\*\*[+-][\d,]+ sins\*\* <a:SINS:\d+>(?: <a:\w+:\d+>)?/g, '')
         .replace(/\*\*no sins to lose\*\*/g, '');
  }
  t = t.replace(/(^|\n)[ \t]*\|[ \t]*/g, '$1').replace(/[ \t]*\|[ \t]*(?=\n|$)/g, '').replace(/[ \t]*\|[ \t]*/g, stripSins ? ' ' : ' · ');
  return t.split('\n').map(l => l.trim()).filter(Boolean).join('\n').trim();
}

const CONFESS_FOOTERS = [
  "/cleanse to attempt damage control (won't help)",
  "regret still high? /cleanse. 200 sins. no promises.",
  "/cleanse exists. it costs 200 sins. it might even work.",
  "feeling dirty? /cleanse. feeling richer? don't.",
  "want to undo this? /cleanse. (you can't. but pay anyway.)",
  "damage control is /cleanse. it's a coin flip with feelings.",
  "the regret is yours now. /cleanse can try to take it. for a fee.",
  "/cleanse: pay 200 sins to maybe feel better. what a deal.",
];

const CLEANSE_FOOTERS = [
  "psst. /confess is free. what's the worst that could happen.",
  "still full of regret? /confess costs nothing. emotionally it costs everything.",
  "feeling guilty? /confess. the bot is listening. judging, but listening.",
  "your regret won't confess itself. /confess",
  "can't afford another cleanse? /confess is free. allegedly.",
  "pro tip: confessing is free. the consequences aren't. /confess",
  "go touch grass. or /confess. either works.",
  "cleanse is for cowards. real ones /confess.",
  "you have secrets. the bot has a /confess command. do the math.",
  "the regret isn't going anywhere. but you could /confess about it.",
  "therapy is expensive. /confess is free. results may vary. violently.",
  "get it off your chest. /confess. no refunds on emotions.",
  "you paid 200 sins to feel this. /confess is free. just saying.",
  "/confess. it's free. what could possibly go wrong. (a lot.)",
  "your regret called. it wants you to /confess.",
  "be brave. /confess. the bot has seen worse.",
  "a wise person once said /confess. that person was lying but do it anyway.",
  "cleanse failed? maybe the real cleanse was the /confess we made along the way.",
  "the confession booth is open. it's the chat. /confess",
  "you could keep that regret to yourself. or you could /confess and make it everyone's problem.",
  "risk it for the biscuit. /confess.",
  "your sins are showing. /confess to make it worse.",
  "no one's judging. (everyone is judging.) /confess",
  "the secret to a clean conscience is lying. second best is /confess.",
  "gambling addicts hate this one trick: /confess.",
];

// ─── CLEANSE COMMAND ──────────────────────────────────────────────────────────
async function handleCleanse(guildId, userId, username, replyFn) {
  await economy.getUser(userId, username);
  const user = await economy.getUser(userId, username);

  // Cooldown check
  const lastCleanse = user.last_cleanse ? new Date(user.last_cleanse).getTime() : 0;
  const cooldownLeft = CLEANSE_COOLDOWN_MS - (Date.now() - lastCleanse);
  if (cooldownLeft > 0) {
    const h = Math.floor(cooldownLeft / 3_600_000);
    const m = Math.floor((cooldownLeft % 3_600_000) / 60_000);
    return replyFn({ embeds: [new EmbedBuilder().setColor('#2B0057')
      .setDescription(`<a:RojasClock:1511506715453947904> cleanse is on cooldown. **${h}h ${m}m** remaining.\nyou can't escape your regret that fast. <a:hmmdevil:1495665623219306647>`)
    ]});
  }

  const COST = 200;
  const bal  = await guildEconomy.getBalance(guildId, userId);
  if (bal < COST) {
    return replyFn({ embeds: [new EmbedBuilder().setColor('#2B0057')
      .setDescription(`<:wrong:1495666083594502174> you need **${COST} sins** <a:SINS:1522338223613804724> to cleanse.\nyou don't even have enough to try to fix yourself. <a:pray:1495665631775817778>`)
    ]});
  }

  const currentRegret = await economy.getRegret(userId);
  if (currentRegret === 0) {
    return replyFn({ embeds: [new EmbedBuilder().setColor('#C9B1FF')
      .setDescription(`😐 your regret is at 0. there's nothing to cleanse.\nthat's either really good or really suspicious.`)
    ]});
  }

  // Deduct cost
  await guildEconomy.removeFunds(guildId, userId, username, COST, 'Cleanse attempt');

  // Success rate drops at high regret
  const successPenalty = Math.min(0.30, currentRegret / 50_000);
  const roll = Math.random();

  let description, color, regretDelta = 0;

  if (roll < Math.max(0.10, 0.50 - successPenalty)) {
    // Full success
    const removed = Math.floor(currentRegret * (0.4 + Math.random() * 0.3));
    await economy.addRegret(userId, -removed);
    regretDelta = -removed;
    description = pick(CLEANSE_SUCCESS)(removed, COST);
    color = '#C9B1FF';
  } else if (roll < Math.max(0.20, 0.70 - successPenalty)) {
    // Weak success
    const removed = Math.floor(currentRegret * (0.05 + Math.random() * 0.10));
    await economy.addRegret(userId, -removed);
    regretDelta = -removed;
    description = pick(CLEANSE_WEAK)(removed, COST);
    color = '#9B6DFF';
  } else if (roll < Math.max(0.40, 0.90 - successPenalty)) {
    // Fail
    description = pick(CLEANSE_FAIL)(COST);
    color = '#7B2FBE';
  } else {
    // Backfire
    const gained = Math.floor(200 + Math.random() * 400);
    await economy.addRegret(userId, gained);
    regretDelta = gained;
    description = pick(CLEANSE_BACKFIRE)(gained, COST);
    color = '#4B0082';
  }

  // Update cooldown
  const { db } = require('../utils/database');
  await db.run('UPDATE users SET last_cleanse = NOW() WHERE user_id = ?', [userId]);

  const newRegret  = await economy.getRegret(userId);
  const newBalance = await guildEconomy.getBalance(guildId, userId);

  const nextTs = Math.floor((Date.now() + CLEANSE_COOLDOWN_MS) / 1000);
  const title  = regretDelta < 0 ? `-${Math.abs(regretDelta).toLocaleString()} regret`
               : regretDelta > 0 ? `+${regretDelta.toLocaleString()} regret`
               : 'No change';

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(`<:sinners:1563284223547281459> ${title}`)
    .setDescription(cleanResultText(description, false))
    .addFields(
      { name: '<a:SINS:1522338223613804724> Sins',   value: newBalance.toLocaleString(), inline: true },
      { name: '<a:pray:1495665631775817778> Regret', value: newRegret.toLocaleString(),  inline: true },
      { name: '<a:RojasClock:1511506715453947904> Next cleanse', value: `<t:${nextTs}:f> (<t:${nextTs}:R>)`, inline: true },
    )
    .setFooter({ text: pick(CLEANSE_FOOTERS) });

  return replyFn({ embeds: [embed] });
}

// ─── CONFESS COMMAND ──────────────────────────────────────────────────────────
async function handleConfess(guildId, userId, username, replyFn) {
  await economy.getUser(userId, username);
  const user = await economy.getUser(userId, username);

  // Cooldown check
  const lastConfess = user.last_confess ? new Date(user.last_confess).getTime() : 0;
  const cooldownLeft = CONFESS_COOLDOWN_MS - (Date.now() - lastConfess);
  if (cooldownLeft > 0) {
    const h = Math.floor(cooldownLeft / 3_600_000);
    const m = Math.floor((cooldownLeft % 3_600_000) / 60_000);
    return replyFn({ embeds: [new EmbedBuilder().setColor('#2B0057')
      .setDescription(`<a:RojasClock:1511506715453947904> too soon to confess again. **${h}h ${m}m** left.\nyou need to live with what you did first. <a:hmmdevil:1495665623219306647>`)
    ]});
  }

  const currentRegret = await economy.getRegret(userId);
  const currentBal    = await guildEconomy.getBalance(guildId, userId);

  if (currentRegret < 100) {
    return replyFn({ embeds: [new EmbedBuilder().setColor('#2B0057')
      .setDescription(`😐 you don't have enough regret to confess.\nbuild up more bad decisions first. <a:pray:1495665631775817778>`)
    ]});
  }

  // High regret = more punishment outcomes
  const chaosBonus = Math.min(0.25, currentRegret / 20_000);
  const roll = Math.random();

  let description, color, sinDelta = 0, regretDelta = 0;

  if (roll < 0.07) {
    // Jackpot (rare)
    const sinGain = 800 + Math.floor(Math.random() * 800);
    const regRemoved = Math.floor(currentRegret * 0.4);
    await guildEconomy.addFunds(guildId, userId, username, sinGain, 'Confess jackpot');
    await economy.addRegret(userId, -regRemoved);
    sinDelta = sinGain; regretDelta = -regRemoved;
    description = pick(CONFESS_JACKPOT)(sinGain, regRemoved);
    color = '#C9B1FF';
  } else if (roll < 0.07 + Math.max(0.20, 0.38 - chaosBonus)) {
    // Trade
    const sinGain   = Math.floor(100 + Math.random() * 400);
    const regRemoved = Math.floor(sinGain * (0.8 + Math.random() * 0.4));
    await guildEconomy.addFunds(guildId, userId, username, sinGain, 'Confess trade');
    await economy.addRegret(userId, -Math.min(regRemoved, currentRegret));
    sinDelta = sinGain; regretDelta = -Math.min(regRemoved, currentRegret);
    description = pick(CONFESS_TRADE)(sinGain, Math.min(regRemoved, currentRegret));
    color = '#C9B1FF';
  } else if (roll < 0.60 - chaosBonus) {
    // Neutral chaos
    const sinGain  = Math.floor(50 + Math.random() * 150);
    const regGain  = Math.floor(100 + Math.random() * 200);
    await guildEconomy.addFunds(guildId, userId, username, sinGain, 'Confess neutral');
    await economy.addRegret(userId, regGain);
    sinDelta = sinGain; regretDelta = regGain;
    description = pick(CONFESS_NEUTRAL)(sinGain, regGain);
    color = '#9B6DFF';
  } else if (roll < 0.85) {
    // Punishment
    const sinLoss = Math.floor(100 + Math.random() * 500);
    const regGain = Math.floor(200 + Math.random() * 500);
    const actualLoss = Math.min(sinLoss, currentBal);
    if (actualLoss > 0) await guildEconomy.removeFunds(guildId, userId, username, actualLoss, 'Confess punishment');
    await economy.addRegret(userId, regGain);
    sinDelta = -actualLoss; regretDelta = regGain;
    description = pick(CONFESS_PUNISHMENT)(actualLoss, regGain);
    color = '#7B2FBE';
  } else {
    // Disaster — costs a share of the balance (never a full wipe)
    const sinLoss = Math.max(0, Math.floor(Number(currentBal) * CONFESS_DISASTER_LOSS_PCT));
    if (sinLoss > 0) await guildEconomy.removeFunds(guildId, userId, username, sinLoss, 'Confess disaster');
    await economy.addRegret(userId, 1000);
    sinDelta = -sinLoss; regretDelta = 1000;
    description = pick(CONFESS_DISASTER)(sinLoss);
    color = '#4B0082';
  }

  // Update cooldown
  const { db } = require('../utils/database');
  await db.run('UPDATE users SET last_confess = NOW() WHERE user_id = ?', [userId]);

  const newRegret  = await economy.getRegret(userId);
  const newBalance = await guildEconomy.getBalance(guildId, userId);

  const nextTs = Math.floor((Date.now() + CONFESS_COOLDOWN_MS) / 1000);
  const parts = [];
  if (sinDelta !== 0) parts.push(`${sinDelta > 0 ? '+' : '-'}${Math.abs(sinDelta).toLocaleString()} sins <a:SINS:1522338223613804724>`);
  if (regretDelta !== 0) parts.push(`${regretDelta > 0 ? '+' : '-'}${Math.abs(regretDelta).toLocaleString()} regret`);
  const title = parts.join(' · ') || 'No change';

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(`<:sinners:1563284223547281459> ${title}`)
    .setDescription(cleanResultText(description, true))
    .addFields(
      { name: '<a:SINS:1522338223613804724> Sins',   value: newBalance.toLocaleString(), inline: true },
      { name: '<a:pray:1495665631775817778> Regret', value: newRegret.toLocaleString(),  inline: true },
      { name: '<a:RojasClock:1511506715453947904> Next confess', value: `<t:${nextTs}:f> (<t:${nextTs}:R>)`, inline: true },
    )
    .setFooter({ text: pick(CONFESS_FOOTERS) });

  return replyFn({ embeds: [embed] });
}

// ─── MODULE EXPORTS ───────────────────────────────────────────────────────────
module.exports = {
  name: 'daily',

  async handleCommand(message, args, command) {
    if (command === 'daily') {
      return handleDaily(message.guild.id, message.author.id, message.author.username,
        data => message.reply(data));
    }
    if (command === 'cleanse') {
      return handleCleanse(message.guild.id, message.author.id, message.author.username,
        data => message.reply(data));
    }
    if (command === 'confess') {
      return handleConfess(message.guild.id, message.author.id, message.author.username,
        data => message.reply(data));
    }
  },

  async handleSlash(interaction, commandName) {
    await interaction.deferReply().catch(() => {});
    const replyFn = data => interaction.editReply(data);
    if (commandName === 'daily')   return handleDaily(interaction.guild.id, interaction.user.id, interaction.user.username, replyFn);
    if (commandName === 'cleanse') return handleCleanse(interaction.guild.id, interaction.user.id, interaction.user.username, replyFn);
    if (commandName === 'confess') return handleConfess(interaction.guild.id, interaction.user.id, interaction.user.username, replyFn);
  },
};
