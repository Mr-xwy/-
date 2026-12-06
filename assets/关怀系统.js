/**
 * 关怀系统 care.js —— v2「只有温暖」
 * ---------------------------------------------------------------
 * 这一版砍掉了所有"教学"内容：没有学习方法、没有"你应该"、没有进度催促、
 * 没有对错评价。只保留四件事：
 *   看见你 · 允许你 · 陪着你 · 关心你的身体和情绪
 *
 * 硬规则（写死在语料与引擎里）：
 *   1. 关怀里不出现：应该/建议/试试/先学/复习/效率/进度/加油/你可以更好
 *   2. 不催学习，反而在深夜劝睡；不拿停留时长做指标
 *   3. 不假装知道天气与位置；只按季节与节气说冷暖
 *   4. 不打扰：左下角小卡片，8 秒自收，可关可静音，绝不遮挡
 *   5. 不重复、不刷屏：≥100 秒一条，深夜整场只一次
 */

(function (global) {
  'use strict';

  /* ============================================================
     语料：只说温度
     ============================================================ */

  const WARM_STUDENT = [
    '我在。',
    '不用回我，我就是想让你知道有人在。',
    '今天也辛苦了。',
    '你可以什么都不做。',
    '不想学就不学，这一天不会因此变糟。',
    '累了就说累，不用硬撑。',
    '慢一点，没人催你。',
    '你不必每一分钟都很用力。',
    '想歇就歇，我等你。',
    '今天过得怎么样？不用回答。',
    '你值得被好好对待。',
    '不管今天做成了什么，你都没让人失望。',
    '你不是一个人在这儿。',
    '有时候什么都不做，也是一种照顾自己。',
    '我一直觉得，你比你以为的更坚韧。',
    '你不用向任何人证明什么。',
    '这一会儿，你可以只属于你自己。',
    '如果今天很难，那不是你的错。',
    '我在这儿，不着急。',
    '你不需要一直很厉害，你只需要在。',
    '今天也谢谢你，愿意坐在这里。',
    '偶尔停一下，不会有人怪你。',
    '你不欠任何人一个"更好的自己"。'
  ];

  const WARM_TEACHER = [
    '您也累了吧。',
    '今天课很多吧。',
    '我在。',
    '您已经做得够多了。',
    '别把什么事都往自己身上扛。',
    '您也是需要被照顾的人。',
    '作业明天还在，您先歇。',
    '嗓子哑了，就少说两句。',
    '有些事做不完，不是您的问题。',
    '您不必对所有人负责到底。',
    '今天有什么不顺心的吗？不用回答我。',
    '您教出去的东西，有些要很多年后才会发芽。',
    '这一会儿，您可以不当老师。',
    '辛苦了，真的。',
    '您值得被好好对待。',
    '不用总是那么稳，累的时候也可以叹气。',
    '您也会有撑不住的时候，这很正常。',
    '今天先到这儿，也完全可以。'
  ];

  /* 身体与冷暖：只关心人，不指导学习 */
  const BODY = [
    '天冷了，多穿一件。',
    '手凉的话，先捂热。',
    '喝口水吧。',
    '眼睛累了吧，看看远处。',
    '坐得有点久了，站一下。',
    '肩膀放下来一点。',
    '开条窗缝吧，换换气。',
    '饿了吧？先吃点东西。',
    '脖子是不是有点僵？转一转。',
    '灯光有点暗，把灯开亮一点。',
    '今天风大，出门注意。',
    '地有点凉，别光脚。'
  ];

  /* 情绪：允许，不劝解 */
  const FEELING = [
    '心里堵的时候，不用假装没事。',
    '难过就难过一会儿。',
    '你已经撑了很久了。',
    '有些日子就是很难，不是你的错。',
    '如果今天想哭，就哭吧。',
    '你不必一直坚强。',
    '被理解会好受一点，我希望我能。',
    '自我怀疑的时候，想想你以前也这样挺过来了。',
    '烦躁也是正常的，人不是机器。',
    '不开心就不用笑，对着我也一样。',
    '你现在这样，就已经足够好了。'
  ];

  /* 节日：只祝福，不安排 */
  const HOLIDAY = {
    '01-01': ['新年好。新的一年，先照顾好自己。', '新年的第一天，愿你被温柔对待。'],
    '02-14': ['今天有点甜。你值得被喜欢。'],
    '03-08': ['今天是你的节日。愿你被好好珍视。'],
    '05-01': ['劳动节。今天可以什么都不干。'],
    '05-04': ['青年节。你正处在很好的年纪。'],
    '06-01': ['儿童节快乐。你心里那个小孩也值得被抱一抱。'],
    '09-10': ['教师节。您辛苦了，真的。', '这一天属于您。'],
    '10-01': ['国庆快乐。愿这几天你过得松快。'],
    '12-25': ['圣诞夜，愿有一盏灯为你亮着。'],
    '12-31': ['今年最后一天。回头看，你已经走了很远。']
  };

  /* 节气：只谈冷暖与景色，不给建议 */
  const SOLAR_TERM = {
    '02-04': ['立春。风开始变软了。'],
    '03-05': ['惊蛰。连虫子都慢慢醒了，你也可以慢慢来。'],
    '05-05': ['立夏。白天变长了，光也变暖了。'],
    '06-21': ['夏至。一年里白天最长的一天。'],
    '08-07': ['立秋。早晚会凉下来。'],
    '09-07': ['白露。露水重了，早上有点凉。'],
    '10-23': ['霜降。天要冷了。'],
    '12-07': ['大雪。外面的风很硬，你要穿暖一点。']
  };

  /* 季节：只说体感 */
  const SEASON = {
    spring: ['春天了，风是软的。', '这个季节容易犯困，困了就睡一会儿，没关系的。',
             '换季容易感冒，照顾好自己。'],
    summer: ['天热，多喝水。', '空调房里待久了，人会有点闷。',
             '夏天中午最晒，别在外面站太久。'],
    autumn: ['入秋了，早晚凉。', '秋天光很软，是一年里最好看的季节。',
             '秋燥，嗓子容易干。'],
    winter: ['天冷了，多穿点。', '冬天起床很难，起来了就已经很好。',
             '日照少的时候人会懒，那不是你的问题。']
  };

  /* 时段：只说体谅 */
  const TIME = {
    dawn: ['这么早就起来了。', '早。今天也慢慢来。'],
    morning: ['上午好。愿你今天顺顺的。'],
    noon: ['中午了，先吃饭。'],
    afternoon: ['下午了，人容易困。'],
    evening: ['晚上了。天黑了就早点回。'],
    night: ['很晚了。我不是催你，只是觉得你该睡个好觉。',
            '这个点还醒着。明天的事，明天再想。',
            '深夜的情绪会被放大，别在这时候为难自己。']
  };

  /* 状态：只陪伴，不指路 */
  const STATE = {
    long: ['坐了挺久了。我不是催你，只是有点担心你的腰。',
           '这么久没动，起来走两步吧，就两步。',
           '你的眼睛需要看看远处。',
           '要不要先喝点水？我等你。'],
    stuck: ['卡住的感觉我懂，很闷。',
            '卡住不代表你不行，真的。',
            '先放着吧，它不会跑。',
            '这种时候人容易怀疑自己，别信。'],
    done: ['嗯，你做完了。我为你高兴。',
           '这一小步也是你的。',
           '你做得很认真，我看见了。'],
    back: ['你回来啦。', '刚才那杯水喝了吗？'],
    idle: ['在发呆吗？发呆也挺好的。']
  };

  const TEACHER_STATE = {
    long: ['连着上课了吧。', '今天站了很久吧。', '课间坐着的时候，什么都别干。'],
    grading: ['改到第几本了？剩下的明天再说。', '您的眼睛也需要休息。'],
    voice: ['您的声音今天有点哑。', '先说这么多吧，剩下的明天讲。'],
    weekend: ['周末了。今天可以不产出任何东西。', '休息日，就该休息。']
  };

  /* ============================================================
     工具与引擎
     ============================================================ */

  const LS_SEEN = 'care.seen.v2';
  const LS_MUTE = 'care.mute.v2';
  const LS_MODE = 'care.mode.v2';

  // 语料自检：关怀里不许出现教学词
  const BANNED = ['应该', '建议', '试试', '复习', '效率', '进度', '加油', '先学', '前置', '方法', '记得要'];

  function audit(list) {
    return list.filter(t => BANNED.some(w => t.indexOf(w) >= 0));
  }

  function today() {
    const d = new Date();
    return String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function nearestTerm() {
    const cur = new Date();
    let best = null, bestDiff = 99;
    Object.keys(SOLAR_TERM).forEach(k => {
      const [m, day] = k.split('-').map(Number);
      const t = new Date(cur.getFullYear(), m - 1, day);
      const diff = Math.abs((t - cur) / 86400000);
      if (diff < bestDiff) { bestDiff = diff; best = { md: k, text: SOLAR_TERM[k][0] }; }
    });
    return bestDiff <= 2 ? best : null;
  }

  function seasonKey() {
    const m = new Date().getMonth() + 1;
    return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
  }

  function seasonName(k) {
    return { spring: '春', summer: '夏', autumn: '秋', winter: '冬' }[k] || '';
  }

  function timeKey() {
    const h = new Date().getHours();
    if (h >= 22 || h < 6) return 'night';
    if (h < 9) return 'dawn';
    if (h < 12) return 'morning';
    if (h < 14) return 'noon';
    if (h < 18) return 'afternoon';
    return 'evening';
  }

  function pick(list, seen) {
    const pool = list.filter(t => seen.indexOf(t) < 0);
    const arr = pool.length ? pool : list;
    return arr[Math.floor(Math.random() * arr.length)];
  }

  const Care = {
    mode: 'student',
    muted: false,
    host: null,
    el: null,
    lastAt: 0,
    nightDone: false,
    seen: [],
    minGap: 100000,
    stayMs: 8000,
    onSay: null,

    init(opts) {
      const o = opts || {};
      this.host = o.host || document.body;
      try {
        this.muted = localStorage.getItem(LS_MUTE) === '1';
        this.mode = localStorage.getItem(LS_MODE) || o.mode || 'student';
        this.seen = JSON.parse(localStorage.getItem(LS_SEEN) || '[]');
      } catch (e) { this.mode = o.mode || 'student'; }

      this.el = document.createElement('div');
      this.el.className = 'care-pop';
      this.el.innerHTML =
        '<div class="care-pop__ico">' +
          '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5">' +
            '<path d="M10 16s-6-3.6-6-7.6A3.4 3.4 0 0 1 10 6a3.4 3.4 0 0 1 6 2.4C16 12.4 10 16 10 16z"/>' +
          '</svg>' +
        '</div>' +
        '<div class="care-pop__body"><p class="care-pop__text"></p>' +
        '<span class="care-pop__hint"></span></div>' +
        '<button class="care-pop__x" title="知道了">×</button>';
      this.host.appendChild(this.el);
      this.el.querySelector('.care-pop__x').onclick = () => this.hide();
      this.el.addEventListener('mouseenter', () => { this.stay = true; });
      this.el.addEventListener('mouseleave', () => { this.stay = false; });
      return this;
    },

    setMode(mode) {
      this.mode = mode === 'teacher' ? 'teacher' : 'student';
      try { localStorage.setItem(LS_MODE, this.mode); } catch (e) {}
    },

    mute(flag) {
      this.muted = flag === undefined ? !this.muted : !!flag;
      try { localStorage.setItem(LS_MUTE, this.muted ? '1' : '0'); } catch (e) {}
      if (this.muted && this.el) this.hide();
      return this.muted;
    },

    compose(kind) {
      const teacher = this.mode === 'teacher';
      const h = today();

      if (timeKey() === 'night' && this.nightDone && !kind) return null;

      if (kind === 'stuck') return { text: pick(STATE.stuck, this.seen), tag: '' };
      if (kind === 'done') return { text: pick(STATE.done, this.seen), tag: '' };
      if (kind === 'return') return { text: pick(STATE.back, this.seen), tag: '' };
      if (kind === 'longStudy') {
        const pool = teacher ? TEACHER_STATE.long.concat(TEACHER_STATE.grading) : STATE.long;
        return { text: pick(pool, this.seen), tag: '' };
      }
      if (kind === 'idle') return { text: pick(STATE.idle, this.seen), tag: '' };

      // 常规：节日 > 节气 > 深夜 > 时段 > 季节 > 身体/情绪 > 通用
      if (HOLIDAY[h]) return { text: pick(HOLIDAY[h], this.seen), tag: '今天' };
      const term = nearestTerm();
      if (term && Math.random() < .6) return { text: term.text, tag: '节气' };

      const tk = timeKey();
      if (TIME[tk] && Math.random() < .5) return { text: pick(TIME[tk], this.seen), tag: '' };

      const sk = seasonKey();
      if (SEASON[sk] && Math.random() < .5) return { text: pick(SEASON[sk], this.seen), tag: seasonName(sk) };

      if (Math.random() < .35) return { text: pick(BODY, this.seen), tag: '' };
      if (Math.random() < .3) return { text: pick(FEELING, this.seen), tag: '' };

      return { text: pick(teacher ? WARM_TEACHER : WARM_STUDENT, this.seen), tag: '' };
    },

    notify(kind, force) {
      if (this.muted) return false;
      const now = Date.now();
      if (!force && now - this.lastAt < this.minGap) return false;

      const msg = this.compose(kind || 'idle');
      if (!msg) return false;

      if (timeKey() === 'night') this.nightDone = true;
      this.lastAt = now;
      this.show(msg.text, msg.tag);
      return true;
    },

    show(text, tag) {
      this.el.querySelector('.care-pop__text').textContent = text;
      this.el.querySelector('.care-pop__hint').textContent = tag ? '· ' + tag : '';
      this.el.classList.add('on');
      this.stay = false;
      clearTimeout(this._timer);
      this._timer = setTimeout(() => { if (!this.stay) this.hide(); }, this.stayMs);

      this.seen.push(text);
      this.seen = this.seen.slice(-140);
      try { localStorage.setItem(LS_SEEN, JSON.stringify(this.seen)); } catch (e) {}
      if (this.onSay) this.onSay(text, tag);
    },

    hide() {
      clearTimeout(this._timer);
      this.el.classList.remove('on');
    },

    mountToggle(hostEl) {
      const b = document.createElement('button');
      b.className = 'care-toggle';
      const sync = () => {
        b.textContent = this.muted ? '允许它说话' : '暂时安静';
        b.title = this.muted ? '重新接收' : '不再弹出';
      };
      b.onclick = () => { this.mute(); sync(); };
      sync();
      hostEl.appendChild(b);
    },

    /* 自检：返回含有教学词的句子（应为空） */
    audit() {
      return [].concat(
        audit(WARM_STUDENT), audit(WARM_TEACHER), audit(BODY), audit(FEELING),
        audit(STATE.long), audit(STATE.stuck), audit(STATE.done),
        audit(TIME.night), audit(SEASON.autumn)
      );
    }
  };

  global.Care = Care;
})(window);
