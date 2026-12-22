/* Memory Anchor: turns a sentence into a task, a time and a risk level. No network. */
(function (root) {
  'use strict'
  const HIGH = /烧水|煮|炖|炉|煤气|燃气|关火|开火|火上|着火|烤|熨斗|\b(?:iron(?:ing)?|boil(?:ing)?|kettle|stove|gas|oven|fry(?:ing)?|cook(?:ing)?|simmer(?:ing)?)\b/i
  const MEDS = /药|\b(?:medicines?|medications?|pills?|tablets?)\b/i
  const DAY = 24 * 60 * 60
  const DIGIT = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
  const WORD = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90 }
  const ZH = '\\d+(?:\\.\\d+)?|[零〇一二两三四五六七八九十百]+'
  const EN = '\\d+(?:\\.\\d+)?|' + Object.keys(WORD).join('|')

  function number(v) {
    if (/^\d/.test(v)) return Number(v)
    if (v.toLowerCase() in WORD) return WORD[v.toLowerCase()]
    let total = 0, digit = null
    for (const c of v) {
      if (c === '百' || c === '十') { total += (digit === null ? 1 : digit) * (c === '百' ? 100 : 10); digit = null }
      else digit = (digit || 0) * 10 + DIGIT[c]
    }
    return total + (digit || 0)
  }

  function duration(t) {
    let m = t.match(new RegExp('(?:再过|再|过)?\\s*(' + ZH + '|半)\\s*个?(半)?\\s*(小时|钟头|分钟|分|秒钟|秒)(半)?\\s*(?:之后|以后|后)?'))
    if (m) {
      const n = (m[1] === '半' ? 0.5 : number(m[1])) + (m[2] || m[4] ? 0.5 : 0)
      return { text: m[0], sec: n * (/小时|钟头/.test(m[3]) ? 3600 : /分/.test(m[3]) ? 60 : 1) }
    }
    m = t.match(/\b(?:in\s+)?half\s+an?\s+hour\b(?:\s+from now)?/i)
    if (m) return { text: m[0], sec: 1800 }
    m = t.match(new RegExp('\\b(?:in\\s+)?(' + EN + ')(\\s+and\\s+a\\s+half)?[\\s-]*(hours?|hrs?|h|minutes?|mins?|seconds?|secs?)\\b(?:\\s+from now)?', 'i'))
    if (!m) return null
    return { text: m[0], sec: (number(m[1]) + (m[2] ? 0.5 : 0)) * (/^h/i.test(m[3]) ? 3600 : /^m/i.test(m[3]) ? 60 : 1) }
  }

  function at(now, h, min, half, tomorrow) {
    // half: 'am' | 'pm' | null (not said)
    if (h > 24 || min > 59) return null
    if (half === 'pm' && h < 12) h += 12
    if (half === 'am' && h === 12) h = 0
    const d = new Date(now)
    d.setHours(h, min, 0, 0)
    if (tomorrow) { d.setDate(d.getDate() + 1); return d }
    if (d <= now && !half && h < 12) { const e = new Date(d); e.setHours(h + 12); if (e > now) return e }
    if (d <= now) d.setDate(d.getDate() + 1)
    return d
  }

  function clock(t, now) {
    let m = t.match(new RegExp('(明天|今天|明早|明晚|今晚)?\\s*(凌晨|早上|上午|中午|下午|傍晚|晚上)?\\s*(\\d{1,2}|[零一二两三四五六七八九十]+)\\s*(点钟|点|[:：])\\s*(半|一刻|三刻|\\d{1,2}|[零一二三四五六七八九十]+)?分?'))
    if (m && !(/[:：]/.test(m[4]) && !m[5]) && !(m[3] === '一' && m[4] === '点' && !m[1] && !m[2] && !m[5])) {
      const min = !m[5] ? 0 : m[5] === '半' ? 30 : m[5] === '一刻' ? 15 : m[5] === '三刻' ? 45 : number(m[5])
      const part = (m[2] || '') + (m[1] || ''), h = number(m[3])
      let half = /下午|傍晚|晚/.test(part) ? 'pm' : /凌晨|早|上午/.test(part) ? 'am' : /中午/.test(part) ? (h < 11 ? 'pm' : null) : null
      let tomorrow = /明/.test(part)
      if (half === 'pm' && h === 12 && /晚/.test(part)) { half = 'am'; tomorrow = true }
      let tail = t.slice(m.index + m[0].length).match(/^\s*(am|pm|a\.m\.|p\.m\.)/i)
      if (tail) half = /^p/i.test(tail[1]) ? 'pm' : 'am'
      const pre = t.slice(0, m.index).match(/(?:\btomorrow\s*)?(?:\bat\s*)?$/i)[0]
      const post = t.slice(m.index + m[0].length + (tail ? tail[0].length : 0)).match(/^\s*tomorrow\b/i)
      const d = at(now, h, min, half, tomorrow || /tomorrow/i.test(pre) || !!post)
      if (d) return { text: pre + m[0] + (tail ? tail[0] : '') + (post ? post[0] : ''), at: d }
    }
    m = t.match(/\b(tomorrow\s+)?(?:at\s+(\d{1,2})(?:\s*(am|pm|a\.m\.|p\.m\.))?|(\d{1,2})\s*(am|pm|a\.m\.|p\.m\.))(?![\d:])(\s+tomorrow\b)?/i)
    if (!m) return null
    const half = m[3] || m[5]
    const d = at(now, Number(m[2] || m[4]), 0, half ? (/^p/i.test(half) ? 'pm' : 'am') : null, !!(m[1] || m[6]))
    return d ? { text: m[0], at: d } : null
  }

  function taskName(t, used) {
    let s = used ? t.replace(used, ' ') : t
    s = s.replace(/^[\s，,。.、]*(?:小安|hey anchor)[\s，,。.、]*/i, '')
    for (let i = 0; i < 3; i++) {
      s = s.replace(/^[\s，,。.、]*(?:请|帮我|麻烦)?(?:记录一下|记一下|提醒我一下|提醒我|记得|别忘了|我要|我得|我正在|我在|(?:please\s+)?remind me(?:\s+(?:to|about|that))?|remember to|don['’]t forget to|i need to|i have to)\s*/i, '')
    }
    s = s.replace(/^(?:要|to\s+)(?=\S)/i, '').replace(/[\s，,。.、]*(?:的时候)?(?:提醒我)?[\s，,。.、]*$/, '').replace(/\s+/g, ' ').trim()
    s = s.replace(/^[，,。.、\s]+/, '')
    return /^[a-z]/.test(s) ? s[0].toUpperCase() + s.slice(1) : s
  }

  function parse(raw, now) {
    now = now || new Date()
    const t = String(raw).trim()
    const kind = HIGH.test(t) ? 'safety' : MEDS.test(t) ? 'meds' : 'daily'
    const c = clock(t, now), d = c ? null : duration(t)
    let sec, guessed = false
    if (c) sec = (c.at - now) / 1000
    else if (d && d.sec > 0) sec = d.sec
    else { guessed = true; sec = kind === 'safety' ? 240 : kind === 'meds' ? 900 : 1200 }
    sec = Math.min(2 * DAY, Math.max(5, sec))
    return { task: taskName(t, c ? c.text : d ? d.text : ''), kind, guessed, due: now.getTime() + Math.round(sec * 1000) }
  }

  const api = { parse }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else root.AnchorRules = api
})(this)
