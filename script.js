
(() => {
  // ===== 今回の設定 =====
  const MAX_MISS = 5;
  const MATCH_QUESTIONS = 15;    // 1戦の通常問題数
  const DAY_QUESTIONS = 45;      // 1日分＝15問×3戦
  const CYCLE_DAYS = 8;         // 4日ごとに表/裏を切り替える
  const PROGRESS_KEY = 'tashizan_boss_8day_v1';
  const WRONG_LOG_KEY = 'tashizan_boss_wrong_log_v1';
  const WRONG_LOG_LIMIT = 100;

  // promotion: 3問連続でこの秒数未満なら次へ。
  // hit: この秒数以上、または誤答なら1回被弾。
  const BOSSES = [
    {promotion:5.0, hit:5.0},
    {promotion:4.2, hit:5.0},
    {promotion:3.0, hit:4.2},
    {promotion:1.8, hit:3.0},
    {promotion:1.2, hit:1.8}
  ];

  // 5段階ボス画像（1～5の順）
  const BOSS_IMAGES = [
    'https://i.postimg.cc/3RWTGwTn/BAA6DBAD-7D27-4AF0-BB16-A0055E42A93C.png',
    'https://i.postimg.cc/RVwNhgGB/75F9CF1D-ED5D-44EE-A625-48287539B001.png',
    'https://i.postimg.cc/Xqd7Zvfk/32F8CD3F-5F7F-4871-9DBE-B9B094D699E8.png',
    'https://i.postimg.cc/kGbvYL8f/4D650CEE-5A82-49E2-A145-DBFFAA078F6D.png',
    'https://i.postimg.cc/VNkBPJnr/57FB1CDC-07B7-4AFB-BBDF-5E5CD5CE3D32.png'
  ];
  const ME_IMAGE =
    'https://i.postimg.cc/kML9k4TL/8ED7DC5C-C8E1-4668-8041-12739B5BAA9B.png';

  // 0体撃破はLOSE、1〜5体の専用CLEAR画像
  const CLEAR_IMAGES = [
    null,
    'https://i.postimg.cc/cCHVKxpK/B7777D4F-69C4-4435-9560-1CB7AAF2DDEC.png',
    'https://i.postimg.cc/wvxrPxTT/039216F4-6F3F-4B59-9A4A-467C906EB791.png',
    'https://i.postimg.cc/m215K5Rq/982AFB22-CC8E-47FB-A62A-74132947690E.png',
    'https://i.postimg.cc/nrNjgzZ7/D844D942-E524-45B3-9002-C4DE865B772F.png',
    'https://i.postimg.cc/fL0dMmLW/A37354B9-B6AA-4E8A-83D9-1E64B44F68AD.png'
  ];

  // 勝敗画像は、プレイ中に裏で先読みして結果画面での読み込み待ちを減らす。
  // 同じURLを重複取得しないようImageオブジェクトを保持する。
  const resultImagesCache=new Map();
  function preloadResultImages(){
    const loseUrl='https://i.postimg.cc/rFGSd19F/69011EC8-F139-40E1-80A5-BC1A17D23E52.png';
    for(const url of [loseUrl,...CLEAR_IMAGES.slice(1)]){
      if(resultImagesCache.has(url))continue;
      const image=new Image();
      image.decoding='async';
      // 表示に使う画像をブラウザキャッシュへ先に読み込んでおく。
      image.src=url;
      resultImagesCache.set(url,image);
    }
  }

  // 元の足し算ボス戦の11レベル・100種類を改変せず使用。
  const LEVELS = {
    1:["1+1","1+2","1+3","1+4","2+1","2+2","2+3","3+1","3+2","4+1"],
    2:["1+5","2+5","3+5","4+5","5+1","5+2","5+3","5+4","5+5"],
    3:["6+1","6+2","6+3","6+4","7+1","7+2","7+3","8+1","8+2","9+1"],
    4:["1+6","1+7","1+8","1+9","2+6","2+7","2+8","3+6","3+7","4+6"],
    5:["2+4","3+3","3+4","4+2","4+3","4+4"],
    6:["5+6","5+7","5+8","5+9","6+5","9+5"],
    7:["1+10","2+10","3+10","10+1","10+2","10+3","10+4","10+5","10+6","10+7"],
    8:["4+10","5+10","6+10","7+10","8+10","9+10","10+8","10+9","10+10"],
    9:["2+9","3+8","3+9","4+7","4+8","4+9","7+4","8+3","8+4","9+2","9+3","9+4"],
    10:["6+6","6+9","7+7","7+8","7+9","9+6","8+8","8+9","9+7","9+8","9+9"],
    11:["6+7","6+8","7+6","8+6","8+7","7+5","8+5"],
  };
  const EXPR_LEVEL = {};
  for(const [lv, list] of Object.entries(LEVELS)){
    for(const expr of list) EXPR_LEVEL[expr] = Number(lv);
  }
  const ALL_EXPRESSIONS = Object.values(LEVELS).flat();
  const FOCUS_WEIGHTS = {9:7,10:7,11:9};
  const WEAK_PLACEHOLDER = '__WEAK__';

  function shuffled(items){
    const arr=[...items];
    for(let i=arr.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [arr[i],arr[j]]=[arr[j],arr[i]];
    }
    return arr;
  }

  // ===== Private account storage and revision-checked cloud sync =====
  const SYNC_KEYS=[PROGRESS_KEY,WRONG_LOG_KEY];
  const SYNC_PREFIX='tashizan-boss:cloud:';
  const config={apiKey:"AIzaSyClX1vzLw0IwXLQdPqXutwUf2LRWK9khyU",authDomain:"learning-games-52903.firebaseapp.com",projectId:"learning-games-52903",storageBucket:"learning-games-52903.firebasestorage.app",messagingSenderId:"549307980261",appId:"1:549307980261:web:ce91736f108649539df70c"};
  let sdk=null,auth=null,db=null,account=null,ready=false,action=false,timer=0,starting=false;
  const el=id=>document.getElementById(id);
  const cacheKey=uid=>SYNC_PREFIX+uid;
  function clean(v){
    if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid save');
    const x={};
    for(const k of SYNC_KEYS)if(Object.prototype.hasOwnProperty.call(v,k)){
      if(typeof v[k]!=='string')throw Error('Invalid value');
      JSON.parse(v[k]);x[k]=v[k];
    }
    return x;
  }
  function guest(){const x={};for(const k of SYNC_KEYS){try{const v=localStorage.getItem(k);if(v!==null)x[k]=v;}catch(_){}}return x;}
  function readCache(uid){try{const x=JSON.parse(localStorage.getItem(cacheKey(uid))||'null');return x&&Number.isInteger(x.rev)&&x.rev>=0?{rev:x.rev,dirty:!!x.dirty,values:clean(x.values)}:null;}catch(_){return null;}}
  function persist(a){try{localStorage.setItem(cacheKey(a.uid),JSON.stringify({rev:a.rev,dirty:a.dirty,values:a.values}));a.localError=false;}catch(e){a.localError=true;console.warn(e);}}
  const learningStorage={
    getItem(k){return account?(account.values[k]??null):localStorage.getItem(k);},
    setItem(k,v){
      const a=account;
      if(!a){localStorage.setItem(k,v);return;}
      if(!a.ready)throw Error('Cloud data not ready');
      if(a.values[k]===v)return;
      a.values[k]=v;a.dirty=true;a.seq++;persist(a);
      if(!a.conflict){clearTimeout(timer);timer=setTimeout(flush,300);}
      syncUI();
    }
  };
  function syncUI(){
    const a=account;
    el('sync-account').textContent=a?(a.email||'Googleアカウントでログイン中'):'同じGoogleアカウントで学習記録を引き継げます。';
    el('sync-status').textContent=!ready?'接続確認中…':!a?(sdk?'未ログイン・この端末に保存':'クラウド接続不可・この端末に保存'):a.conflict?'別端末と記録が異なります。バックアップしてクラウドの記録を読み込んでください。':a.loading?'記録を確認中…':a.localError?'端末への保存に失敗しました。':a.error?'同期に失敗しました。今すぐ同期を押してください。':!a.ready?'学習記録を読み込み中…':a.dirty||a.flushing?'クラウドに保存中…':'✓ クラウド同期済み';
    el('sync-login').hidden=!!a;el('sync-login').disabled=!ready||!sdk||action;
    el('sync-logout').hidden=!a;el('sync-logout').disabled=action||!!a?.flushing||!!a?.loading;
    el('sync-retry').hidden=!a;el('sync-retry').disabled=action||!!a?.loading||!!a?.flushing||!!a?.conflict;
    el('sync-recover').hidden=!a?.conflict;el('sync-recover').disabled=action||!!a?.flushing;
    el('sync-backup').disabled=!ready||action||!!a?.loading;
  }
  const docRef=a=>sdk.doc(db,'users',a.uid,'apps','tashizan-boss');
  function decode(snap){const d=snap.data();if(!d||!Number.isInteger(d.rev)||d.rev<1||typeof d.payload!=='string')throw Error('Invalid cloud record');return {rev:d.rev,values:clean(JSON.parse(d.payload))};}
  function hasProgress(v){
    try{const p=JSON.parse(v[PROGRESS_KEY]||'null');return !!(p&&(p.cursor||p.dayIndex||p.learningDayNumber||p.bestBoss||Object.keys(p.weak||{}).length)||JSON.parse(v[WRONG_LOG_KEY]||'[]').length);}catch(_){return true;}
  }
  async function load(a){
    if(a!==account||a.loading||a.flushing)return false;
    a.loading=true;a.error=false;syncUI();
    try{
      const s=await sdk.getDocFromServer(docRef(a));if(a!==account)return false;
      if(s.exists()){
        const remote=decode(s);
        if(a.dirty&&a.rev!==remote.rev){a.conflict=true;a.ready=true;return false;}
        if(!a.dirty){a.values=remote.values;a.rev=remote.rev;}
      }else if(a.rev!==0){a.conflict=true;a.ready=true;return false;}
      else if(!a.dirty){
        const g=guest();
        if(!a.cached&&hasProgress(g)&&confirm('この端末の学習記録を引き継ぎますか？\nキャンセルすると新しい記録で開始します。元の記録は端末に残ります。'))a.values=g;
        a.dirty=true;a.seq++;
      }
      a.ready=true;a.cached=true;plan=loadPlan();savePlan();persist(a);return true;
    }catch(e){a.error=true;console.warn(e);return false;}
    finally{a.loading=false;if(a===account)syncUI();}
  }
  async function flush(){
    const a=account;if(!a)return true;if(a.flushing)return a.flushing;if(!a.ready||a.conflict)return false;if(!a.dirty)return !a.error;
    clearTimeout(timer);a.error=false;
    a.flushing=(async()=>{
      try{
        while(a===account&&a.dirty&&!a.conflict){
          const rev=a.rev,seq=a.seq,payload=JSON.stringify(a.values);
          if(new TextEncoder().encode(payload).length>900000)throw Error('Record too large');
          const next=await sdk.runTransaction(db,async tx=>{
            const ref=docRef(a),s=await tx.get(ref),actual=s.exists()?decode(s).rev:0;
            if(actual!==rev)throw Error('boss-sync-conflict');
            tx.set(ref,{rev:rev+1,payload,updatedAt:sdk.serverTimestamp()});return rev+1;
          });
          if(a!==account)return false;a.rev=next;a.dirty=a.seq!==seq;persist(a);
        }
        return !a.conflict;
      }catch(e){if(e.message==='boss-sync-conflict')a.conflict=true;else a.error=true;persist(a);console.warn(e);return false;}
    })();
    syncUI();try{return await a.flushing;}finally{a.flushing=null;if(a===account)syncUI();}
  }
  async function syncNow(){
    const a=account;if(!a)return ready;if(a.conflict||a.loading)return false;
    if(a.flushing)await a.flushing;if(a!==account||a.conflict)return false;
    if(!a.ready||!a.dirty){if(!await load(a))return false;}
    if(a!==account)return false;if(a.dirty&&!await flush())return false;return !a.error&&!a.conflict;
  }
  async function authState(user){
    if(ready&&account&&user?.uid===account.uid){action=false;syncUI();return;}
    clearTimeout(timer);
    if(state.inGame||starting)showHome();
    if(!user){account=null;ready=true;action=false;plan=loadPlan();savePlan();syncUI();return;}
    const cached=readCache(user.uid);
    const a={uid:user.uid,email:user.email,values:cached?.values||{},rev:cached?.rev||0,dirty:!!cached?.dirty,cached:!!cached,seq:0,ready:false,loading:false,error:false,localError:false,conflict:false,flushing:null};
    account=a;ready=true;syncUI();
    if(await load(a)&&a.dirty)await flush();if(a===account){action=false;syncUI();}
  }
  function backup(values){
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify({app:'tashizan-boss',version:1,values},null,2)],{type:'application/json'}));
    a.href=url;a.download='tashizan-boss-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function openSync(){closeMenu();el('sync-panel').classList.remove('hidden');syncUI();}
  async function launch(restart=false){
    if(starting||state.inGame||action)return;
    if(!ready){alert('接続確認中です。ログイン・同期をご確認ください。');return;}
    resumeAudio();
    const a=account;starting=true;
    try{
      if(a&&!await syncNow()){openSync();alert('同期を確認してください。');return;}
      if(a!==account)return;
      if(restart)resetAll();else showBattle();
    }finally{starting=false;}
  }
  async function initSync(){
    syncUI();
    el('menu-sync').onclick=openSync;el('sync-close').onclick=()=>el('sync-panel').classList.add('hidden');
    el('sync-login').onclick=async()=>{
      if(!sdk||!ready||action||state.inGame||starting)return;action=true;syncUI();
      try{await sdk.signInWithPopup(auth,new sdk.GoogleAuthProvider());}
      catch(e){action=false;syncUI();alert('Googleログインに失敗しました。Safariのポップアップ設定をご確認ください。\n'+(e.code||''));}
    };
    el('sync-retry').onclick=async()=>{if(action||state.inGame||starting)return;action=true;syncUI();try{await syncNow();}finally{action=false;syncUI();}};
    el('sync-logout').onclick=async()=>{
      if(!account||action||state.inGame||starting||!confirm('ログアウトしますか？ 学習記録はクラウドに残ります。'))return;action=true;syncUI();
      try{if(!await syncNow()){alert('記録を保護するため同期後にログアウトしてください。');return;}await sdk.signOut(auth);}catch(e){alert('ログアウトに失敗しました。');}finally{action=false;syncUI();}
    };
    el('sync-backup').onclick=()=>backup(account?account.values:guest());
    el('sync-recover').onclick=async()=>{
      const a=account;if(!a?.conflict||action||state.inGame||starting)return;
      if(!confirm('端末の未同期記録をバックアップし、クラウドに合わせますか？ 自動統合はされません。'))return;action=true;syncUI();
      try{
        const s=await sdk.getDocFromServer(docRef(a));if(a!==account)return;const r=s.exists()?decode(s):{rev:0,values:{}};
        localStorage.setItem(cacheKey(a.uid)+':conflict:'+Date.now(),JSON.stringify(a.values));backup(a.values);
        a.values=r.values;a.rev=r.rev;a.dirty=!s.exists();a.conflict=false;a.ready=true;a.error=false;a.seq++;plan=loadPlan();savePlan();persist(a);if(a.dirty)await flush();
      }catch(e){console.warn(e);alert('記録の保護のため読み込みを中止しました。');}finally{action=false;syncUI();}
    };
    try{
      const root='https://www.gstatic.com/firebasejs/12.11.0/';
      const [app,authLib,storeLib]=await Promise.all([import(root+'firebase-app.js'),import(root+'firebase-auth.js'),import(root+'firebase-firestore.js')]);
      sdk={...authLib,...storeLib};const instance=app.initializeApp(config);auth=sdk.getAuth(instance);db=sdk.getFirestore(instance);
      sdk.onAuthStateChanged(auth,u=>authState(u).catch(e=>{console.warn(e);ready=true;action=false;syncUI();}),e=>{console.warn(e);sdk=null;ready=true;syncUI();});
    }catch(e){console.warn(e);sdk=null;ready=true;syncUI();}
  }
  window.addEventListener('online',()=>{if(account?.dirty)flush();else if(account&&!state.inGame&&!starting&&!action)syncNow();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&account&&!state.inGame&&!starting&&!action&&!account.conflict)syncNow();});

  function readJSON(key, fallback){
    try{
      const x=JSON.parse(learningStorage.getItem(key));
      return x===null ? fallback : x;
    }catch(_){return fallback;}
  }
  function store(key, value){
    try{learningStorage.setItem(key,JSON.stringify(value));}catch(_){}
  }
  function parseExpr(expr){
    const match=String(expr).match(/^(\d+)\+(\d+)$/);
    if(!match) return null;
    const a=Number(match[1]), b=Number(match[2]);
    return {expr, a, b, ans:a+b};
  }

  // ===== 8日計画：網羅100問＋Lv9-11追加180問＋苦手復習80問 =====
  // 表/裏：45組の交換式＋10個の同数式を5個ずつにして、50問ずつ分ける。
  function makeEightDayPlan(weak={},recentDays=[],learningDayNumber=0){
    const paired=new Map();
    const doubles=[];
    for(const expr of ALL_EXPRESSIONS){
      const q=parseExpr(expr);
      if(q.a===q.b){doubles.push(expr);continue;}
      const key=`${Math.min(q.a,q.b)}+${Math.max(q.a,q.b)}`;
      if(!paired.has(key))paired.set(key,[]);
      paired.get(key).push(expr);
    }
    const fronts=[],backs=[];
    for(const forms of paired.values()){
      if(forms.length!==2)throw Error('表裏ペアに欠落があります');
      const pair=shuffled(forms);
      fronts.push(pair[0]);backs.push(pair[1]);
    }
    const self=shuffled(doubles);
    fronts.push(...self.slice(0,5));
    backs.push(...self.slice(5));
    if(fronts.length!==50 || backs.length!==50)throw Error('100種類の仕分けに失敗しました');

    const halves=[shuffled(fronts),shuffled(backs)];
    const days=[];
    for(const half of halves){
      // 4日間の網羅12〜13問。残りは重点22〜23問と苦手10問。
      let offset=0;
      for(let d=0;d<4;d++){
        const baseCount=d%2===0 ? 13:12;
        const focusCount=35-baseCount;
        const coverage=half.slice(offset,offset+baseCount);
        offset+=baseCount;
        const eligible=half.filter(expr=>FOCUS_WEIGHTS[EXPR_LEVEL[expr]]);
        if(!eligible.length)throw Error('重点レベルがありません');
        const focus=Array.from({length:focusCount},()=>pickWeightedExpr(eligible));
        const arranged=spreadProblems([...coverage,...focus,...Array(10).fill(WEAK_PLACEHOLDER)]);
        days.push(arranged);
      }
    }
    return {version:2,days,dayIndex:0,cursor:0,dayWrong:[],weak,
      halves,weakPicked:[],bestBoss:0,recentDays,learningDayNumber};
  }

  // 問題1種類あたりの倍率を7:7:9で抽選する。
  function pickWeightedExpr(pool){
    const sum=pool.reduce((s,q)=>s+(FOCUS_WEIGHTS[EXPR_LEVEL[q]]||1),0);
    let r=Math.random()*sum;
    for(const q of pool){
      r-=(FOCUS_WEIGHTS[EXPR_LEVEL[q]]||1);
      if(r<0)return q;
    }
    return pool[pool.length-1];
  }
  function spreadProblems(values){
    const source=shuffled(values);
    const out=[];
    while(source.length){
      const candidates=source.filter(q=>q!==out[out.length-1]);
      const choices=candidates.length?candidates:source;
      const choice=choices[Math.floor(Math.random()*choices.length)];
      out.push(choice);
      source.splice(source.indexOf(choice),1);
    }
    return out;
  }
  function loadPlan(){
    const saved=readJSON(PROGRESS_KEY,null);
    if(saved && saved.version===2 && Array.isArray(saved.days) &&
       saved.days.length===8 && saved.days.every(day=>day.length===45) &&
       Array.isArray(saved.halves) && saved.halves.length===2 &&
       saved.halves.every(half=>half.length===50) &&
       Number.isInteger(saved.dayIndex) && saved.dayIndex>=0 && saved.dayIndex<8 &&
       Number.isInteger(saved.cursor) && saved.cursor>=0 && saved.cursor<=45){
      saved.dayWrong=Array.isArray(saved.dayWrong) ? saved.dayWrong : [];
      saved.weak= saved.weak||{};
      saved.weakPicked=Array.isArray(saved.weakPicked) ? saved.weakPicked : [];
      // 旧版の累計履歴はそのまま残し、新しい8学習日履歴だけ追加する。
      saved.learningDayNumber=Number.isInteger(saved.learningDayNumber) && saved.learningDayNumber>=0
        ? saved.learningDayNumber : 0;
      saved.recentDays=Array.isArray(saved.recentDays)
        ? saved.recentDays.filter(d=>d && Number.isInteger(d.day) && d.stats && typeof d.stats==='object'
          && d.day>=saved.learningDayNumber-7 && d.day<=saved.learningDayNumber).slice(-8)
        : [];
      return saved;
    }
    return makeEightDayPlan();
  }
  let plan=loadPlan();
  function savePlan(){store(PROGRESS_KEY,plan);}
  savePlan();
  // 直近8「学習日」＝45問とその日の復習を終えた区切りで数える。
  // 全期間の累計は plan.weak に残し、最近の成績は8日分だけ別管理する。
  function todayRecentStats(){
    const day=plan.learningDayNumber;
    let bucket=plan.recentDays.find(d=>d.day===day);
    if(!bucket){
      bucket={day,stats:{}};
      plan.recentDays.push(bucket);
    }
    plan.recentDays=plan.recentDays.filter(d=>d.day>=day-7 && d.day<=day).slice(-8);
    return bucket.stats;
  }
  function recordPerformance(expr, sec, wrong){
    const relative=Number.isFinite(sec) ? sec/BOSSES[state.stage].promotion : null;
    // 以前から保存している全期間の記録（変更しない）。
    const h=plan.weak[expr]||{count:0,timeSum:0,wrong:0,relativeSum:0};
    h.count++;
    if(Number.isFinite(sec)){
      h.timeSum+=sec*1000;
      h.relativeSum=(h.relativeSum||0)+relative;
    }
    if(wrong)h.wrong++;
    plan.weak[expr]=h;
    // 苦手判定用の最近8学習日分の記録。
    const stats=todayRecentStats();
    const recent=stats[expr]||{count:0,wrong:0,relativeSum:0};
    recent.count++;
    if(relative!==null)recent.relativeSum+=relative;
    if(wrong)recent.wrong++;
    stats[expr]=recent;
  }
  function markDayWrong(expr){
    if(!plan.dayWrong.includes(expr))plan.dayWrong.push(expr);
  }
  function scoreFromStats(h){
    if(!h || !h.count)return 0;
    // 旧版と同じ、誤答率と目標時間比による評価。
    const wrongRate=(h.wrong||0)/(h.count+2);
    const relative=(h.relativeSum||0)/h.count;
    const slow=Math.max(0,Math.min(2,relative-.55));
    return wrongRate*5+slow*1.5;
  }
  function getWeakScore(expr){
    const recent={count:0,wrong:0,relativeSum:0};
    for(const day of plan.recentDays){
      const h=day.stats[expr];
      if(!h)continue;
      recent.count+=h.count||0;
      recent.wrong+=h.wrong||0;
      recent.relativeSum+=h.relativeSum||0;
    }
    if(recent.count){
      // 最近練習していれば最近8学習日の成績だけで判定。
      return scoreFromStats(recent)+Math.random()*0.2;
    }
    // 最近出ていない問題は過去の苦手傾向をごく弱い参考情報にする。
    return scoreFromStats(plan.weak[expr])*0.12+Math.random()*0.15;
  }
  function materializeWeakQuestion(){
    const day=plan.days[plan.dayIndex];
    const active=plan.halves[Math.floor(plan.dayIndex/4)];
    const prev=plan.cursor>0 ? day[plan.cursor-1]:null;
    const next=plan.cursor+1<day.length ? day[plan.cursor+1]:null;
    const eligible=active.filter(expr=>
      expr!==prev && expr!==next && !plan.weakPicked.includes(expr));
    const pool=eligible.length?eligible:active.filter(expr=>expr!==prev && expr!==next);
    const pick=pool.map(expr=>({expr,score:getWeakScore(expr)}))
      .sort((a,b)=>b.score-a.score)[0].expr;
    day[plan.cursor]=pick;
    plan.weakPicked.push(pick);
    savePlan();
    return pick;
  }
  function nextDay(){
    // 1日45問の完了時に進める。カレンダー日付ではなく学習日数で管理。
    const nextLearningDay=plan.learningDayNumber+1;
    const recentDays=plan.recentDays.filter(d=>d.day>=nextLearningDay-7);
    if(plan.dayIndex===7){
      // 8日サイクルをまたいでも直近の成績を引き継ぐ。
      const history=plan.weak;
      plan=makeEightDayPlan(history,recentDays,nextLearningDay);
    }else{
      plan.dayIndex++;
      plan.cursor=0;
      plan.dayWrong=[];
      plan.weakPicked=[];
      plan.learningDayNumber=nextLearningDay;
      plan.recentDays=recentDays;
    }
    savePlan();
  }

  // ===== 元の画面切替・記録コピー =====
  const homeShell=document.getElementById('home-shell');
  const battleShell=document.getElementById('battle-shell');
  const btnStart=document.getElementById('btn-start');
  const menu=document.getElementById('nav-menu');
  const hamburger=document.getElementById('hamburgerBtn');
  const battleHamburger=document.getElementById('battleHamburgerBtn');
  const battleMenu=document.getElementById('battle-nav-menu');
  const clearImage=document.getElementById('clearImage');
  const resultLine=document.getElementById('resultLine');
  const elements={
    arena:document.getElementById('arena'),
    enemyChar:document.getElementById('enemyChar'),
    enemyImg:document.getElementById('enemyImg'),
    meImg:document.getElementById('meImg'),
    enemyHp:document.getElementById('enemyHp'),
    meHp:document.getElementById('meHp'),
    bossLevel:document.getElementById('bossLevelLabel'),
    bossTime:document.getElementById('bossTimeLabel'),
    eqCard:document.getElementById('eqCard'),
    eqText:document.getElementById('eqText'),
    fx:document.getElementById('fxLayer'),
    splash:document.getElementById('screenSplash'),
    retryGrid:document.getElementById('grid25'),
    ovWin:document.getElementById('ovWin'),
    ovLose:document.getElementById('ovLose')
  };
  elements.meImg.src=ME_IMAGE;
  elements.enemyImg.src=BOSS_IMAGES[0];

  let sessionToken=0;
  const state={
    inGame:false, input:'', justJudged:false,
    stage:0, streak:0, miss:0, normalCount:0,
    current:null, mode:'normal', resumeMode:'normal',
    pendingLoss:false, reviewIndex:0, finalMastered:false
  };
  let startedAt=0;
  let frame=0;
  let accepting=false;
  function delay(fn,ms=420){
    const token=sessionToken;
    setTimeout(()=>{if(token===sessionToken)fn();},ms);
  }

  function closeBattleMenu(){
    battleMenu.classList.remove('open');
    battleMenu.setAttribute('aria-hidden','true');
    battleHamburger.setAttribute('aria-expanded','false');
  }
  function closeMenu(){
    menu.classList.remove('open');
    menu.setAttribute('aria-hidden','true');
    closeBattleMenu();
  }
  function showHome(){
    sessionToken++;
    state.inGame=false;
    accepting=false;
    cancelAnimationFrame(frame);
    document.body.classList.add('is-home');
    homeShell.classList.remove('hidden');
    battleShell.classList.add('hidden');
    closeMenu();
    stopBgm();
    elements.fx.innerHTML='';
  }
  function showBattle(){
    preloadResultImages();
    document.body.classList.remove('is-home');
    homeShell.classList.add('hidden');
    battleShell.classList.remove('hidden');
    closeMenu();
    resetAll();
  }
  hamburger.addEventListener('click',()=>{
    if(menu.classList.contains('open')) closeMenu();
    else {menu.classList.add('open');menu.setAttribute('aria-hidden','false');}
  });
  menu.addEventListener('click',e=>{if(e.target===menu)closeMenu();});
  battleHamburger.addEventListener('click',()=>{
    const open=battleMenu.classList.toggle('open');
    battleMenu.setAttribute('aria-hidden',String(!open));
    battleHamburger.setAttribute('aria-expanded',String(open));
  });
  battleMenu.addEventListener('click',e=>{
    if(e.target===battleMenu)closeBattleMenu();
  });
  document.getElementById('battle-menu-home').addEventListener('click',()=>{
    closeBattleMenu();
    showHome();
  });
  document.getElementById('menu-home').addEventListener('click',()=>{
    closeMenu();
    showHome();
  });
  btnStart.addEventListener('click',()=>launch(false));

  function wrongLogsToTsv(logs){
    const clean=x=>String(x??'').replace(/\t/g,' ').replace(/\r?\n/g,' ');
    const rows=[['日付','モード','問題','間違った答え','種類']];
    for(const r of logs) rows.push([r.date,r.mode,r.problem,r.wrongAnswer,r.type]);
    return rows.map(a=>a.map(clean).join('\t')).join('\n');
  }
  function logWrong(expr, answer, type){
    const d=new Date(), pad=x=>String(x).padStart(2,'0');
    const date=`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    const logs=readJSON(WRONG_LOG_KEY,[]);
    if(!Array.isArray(logs)) return;
    logs.unshift({date,mode:'たしざんボス戦',problem:expr,wrongAnswer:String(answer),type});
    store(WRONG_LOG_KEY,logs.slice(0,WRONG_LOG_LIMIT));
  }
  async function copyLog(){
    const logs=readJSON(WRONG_LOG_KEY,[]);
    if(!Array.isArray(logs) || !logs.length){alert('まだ間違い記録がないよ');return;}
    const text=wrongLogsToTsv(logs);
    try{
      if(navigator.clipboard && window.isSecureContext){
        await navigator.clipboard.writeText(text);
      }else{
        const ta=document.createElement('textarea');
        ta.value=text;document.body.appendChild(ta);ta.select();
        document.execCommand('copy');ta.remove();
      }
      alert(`${logs.length}件コピーしたよ`);
    }catch(_){alert('コピーに失敗したよ。もう一回ためしてみて');}
  }
  document.getElementById('btnCopyWrongLog').addEventListener('click',copyLog);

  // ===== 元のBGM・ファンファーレ・効果音を維持 =====
  const AudioCtx=window.AudioContext||window.webkitAudioContext;
  const actx=AudioCtx ? new AudioCtx() : null;
  const BGM_URL='https://otologic.jp/sounds/bgm/pre/GB-RPG-B13-1(Battle2).mp3';
  const FANFARE_URL='https://otologic.jp/sounds/bgm/pre/GB-RPG-B14-1(Victory).mp3';
  let bgmAudio=null;
  let fanfareAudio=null;
  function resumeAudio(){
    if(actx && actx.state!=='running') actx.resume().catch(()=>{});
  }
  function startBgm(){
    if(!bgmAudio){
      bgmAudio=new Audio(BGM_URL);
      bgmAudio.loop=true;
      bgmAudio.preload='auto';
      bgmAudio.volume=.6;
    }
    if(!bgmAudio.paused) return;
    bgmAudio.currentTime=0;
    const p=bgmAudio.play();
    if(p && p.catch) p.catch(()=>{});
  }
  function stopBgm(){
    if(bgmAudio){bgmAudio.pause();bgmAudio.currentTime=0;}
  }
  function stopFanfare(){
    if(fanfareAudio){fanfareAudio.pause();fanfareAudio.currentTime=0;}
  }
  function seClear(){
    stopBgm();stopFanfare();
    if(!fanfareAudio){
      fanfareAudio=new Audio(FANFARE_URL);
      fanfareAudio.loop=false;
      fanfareAudio.volume=.9;
    }
    const p=fanfareAudio.play();
    if(p && p.catch) p.catch(()=>{});
    setTimeout(stopFanfare,2500);
  }
  function beep({f=600,t=.06,gain=.06,type='square',noise=false,sweep=0}={}){
    if(!actx)return;
    const now=actx.currentTime;
    const out=actx.createGain();
    out.gain.setValueAtTime(.0001,now);
    out.gain.exponentialRampToValueAtTime(gain,now+.005);
    out.gain.exponentialRampToValueAtTime(.0001,now+t);
    out.connect(actx.destination);
    if(noise){
      const n=Math.max(1,Math.floor(actx.sampleRate*t));
      const buf=actx.createBuffer(1,n,actx.sampleRate);
      const v=buf.getChannelData(0);
      for(let i=0;i<n;i++)v[i]=(Math.random()*2-1)*.8;
      const src=actx.createBufferSource();src.buffer=buf;
      const filter=actx.createBiquadFilter();filter.type='highpass';
      filter.frequency.value=f;
      src.connect(filter);filter.connect(out);src.start(now);return;
    }
    const osc=actx.createOscillator();osc.type=type;
    osc.frequency.setValueAtTime(f,now);
    if(sweep) osc.frequency.exponentialRampToValueAtTime(Math.max(40,f+sweep),now+t);
    osc.connect(out);osc.start(now);osc.stop(now+t);
  }
  function sePress(){beep({noise:true,f:1200,t:.035,gain:.028});}
  function seMiss(){beep({type:'sawtooth',f:180,t:.11,gain:.06,sweep:-40});}

  // ===== 元の足し算ボス戦の攻撃効果 =====
  function seShot(){
    beep({noise:true,f:1400,t:.09,gain:.07});
    beep({type:'triangle',f:310,t:.13,gain:.045,sweep:-150});
  }
  function seHit(){beep({noise:true,f:650,t:.07,gain:.08});}
  function splashAt(x,y,isBig){
    const n=16,sizeMul=isBig?4.6:1.15;
    const arenaRect=elements.arena.getBoundingClientRect();
    const baseX=x-arenaRect.left,baseY=y-arenaRect.top;
    const token=sessionToken;
    for(let i=0;i<n;i++){
      const d=document.createElement('div');d.className='drop';
      const size=(Math.random()*10+8)*sizeMul;
      d.style.width=size+'px';d.style.height=size+'px';
      d.style.left=baseX+'px';d.style.top=baseY+'px';
      const ang=Math.random()*Math.PI*2;
      const speed=(Math.random()*240+160)*(isBig?.88:1.05);
      const vx=Math.cos(ang)*speed,vy=Math.sin(ang)*speed-210*(isBig?.95:1);
      const life=Math.random()*240+340,start=performance.now();
      elements.fx.appendChild(d);
      const tick=(now)=>{
        if(token!==sessionToken||!state.inGame||now-start>=life){d.remove();return;}
        const t=(now-start)/life;
        const gy=560*(.85+(isBig?.25:.1));
        const px=baseX+vx*t,py=baseY+vy*t+.5*gy*t*t;
        d.style.transform=`translate(-50%,-50%) translate(${px-baseX}px,${py-baseY}px) scale(${1-t*.35})`;
        d.style.opacity=String(1-t);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }
  function waterAttack(){
    // どの正解でも同じ水しぶき・効果音。速度による特別演出はしない。
    const pad=document.getElementById('mini-pad').getBoundingClientRect();
    splashAt(pad.left+pad.width*.5,pad.top+pad.height*.35,false);
    const card=elements.eqCard.getBoundingClientRect();
    splashAt(card.left+card.width/2,card.top+card.height/2,false);
    seShot();seHit();
    elements.eqCard.classList.add('shatter');
  }

  // ===== 元のHP・水しぶきアニメーション =====
  function setHpColor(fill,ratio){
    fill.style.background=`hsl(${120*Math.max(0,Math.min(1,ratio))},85%,45%)`;
  }
  function setBars(){
    const bossRatio=Math.max(0,(3-state.streak)/3);
    const myRatio=Math.max(0,(MAX_MISS-state.miss)/MAX_MISS);
    elements.enemyHp.style.transform=`scaleX(${bossRatio})`;
    elements.meHp.style.transform=`scaleX(${myRatio})`;
    setHpColor(elements.enemyHp,bossRatio);
    setHpColor(elements.meHp,myRatio);
  }
  function updateBoss(){
    const boss=BOSSES[state.stage];
    elements.enemyImg.src=BOSS_IMAGES[state.stage];
    elements.bossLevel.textContent=`BOSS ${state.stage+1} / 5`;
    elements.bossTime.textContent=`${boss.promotion.toFixed(1)}秒 × 3`;
    setBars();
  }
  function enemyShake(){
    elements.enemyChar.classList.remove('hitShake');
    void elements.enemyChar.offsetWidth;
    elements.enemyChar.classList.add('hitShake');
  }
  function screenHit(){
    elements.splash.classList.remove('hit');
    void elements.splash.offsetWidth;
    elements.splash.classList.add('hit');
    const ar=elements.arena.getBoundingClientRect();
    splashAt(ar.left+ar.width*.20,ar.top+ar.height*.82,true);
    elements.arena.classList.remove('shake');
    void elements.arena.offsetWidth;
    elements.arena.classList.add('shake');
    if(navigator.vibrate)navigator.vibrate([55,35,55]);
  }
  function setExpr(){
    if(!state.current) return;
    const answer=state.input===''?'<span class="q">?</span>':state.input;
    elements.eqText.classList.toggle('isLong',state.current.ans>=10);
    elements.eqText.innerHTML=`${state.current.a} + ${state.current.b} = ${answer}`;
  }
  // ===== _fin.zip の5×5足し算マスを配置規則ごと移植 =====
  let qToken=0;
  function clamp(n,min,max){return Math.max(min,Math.min(max,n));}
  const ROW_COUNT=5,COL_COUNT=5;
  function buildGrid(){
    const host = document.getElementById('grid25');
    if(!host) return;
    host.innerHTML = '';
    for(let row=ROW_COUNT; row>=1; row--){
      for(let col=0; col<COL_COUNT; col++){
        const d = document.createElement('div');
        d.className = 'cell';
        d.dataset.row = row;
        d.dataset.col = col;
        host.appendChild(d);
      }
    }
  }
  function resetGrid(){
    const host = document.getElementById('grid25');
    if(!host) return;
    host.querySelectorAll('.cell').forEach(c=> c.innerHTML='');
  }
  function getCell(row, col){
    const host = document.getElementById('grid25');
    if(!host) return null;
    const displayRowFromTop = ROW_COUNT - row;
    const index = displayRowFromTop * COL_COUNT + col;
    return host.children[index] || null;
  }


  function isLevel5BasePattern(a, b){
    const s = Math.min(a,b), l = Math.max(a,b);
    return (
      (s===2 && l===4) ||
      (s===3 && l===3) ||
      (s===3 && l===4) ||
      (s===4 && l===4)
    );
  }
  function applyLevel5Pattern(rows, baseRow, va, vb, colorA, colorB){
    const pair = [
      {v:va, color:colorA},
      {v:vb, color:colorB}
    ].sort((p,q)=>p.v - q.v);
    const small = pair[0];
    const big   = pair[1];
    const r1 = baseRow;
    const r2 = baseRow + 1;
    if(!rows[r1]) rows[r1] = [];
    if(!rows[r2]) rows[r2] = [];
    if(small.v===2 && big.v===4){
      rows[r1].push(...Array(1).fill(small.color));
      rows[r1].push(...Array(4).fill(big.color));
      rows[r2].push(small.color);
    }else if(small.v===3 && big.v===3){
      rows[r1].push(...Array(2).fill(small.color));
      rows[r1].push(...Array(3).fill(big.color));
      rows[r2].push(small.color);
    }else if(small.v===3 && big.v===4){
      rows[r1].push(small.color);
      rows[r1].push(...Array(4).fill(big.color));
      rows[r2].push(...Array(2).fill(small.color));
    }else if(small.v===4 && big.v===4){
      rows[r1].push(small.color);
      rows[r1].push(...Array(4).fill(big.color));
      rows[r2].push(...Array(3).fill(small.color));
    }
  }
  function fillSimple(rows, baseRow, redCnt, blueCnt){
    let r = baseRow;
    let rc = redCnt;
    let bc = blueCnt;
    while(rc>0 || bc>0){
      if(r>ROW_COUNT) break;
      if(!rows[r]) rows[r]=[];
      const rowArr = rows[r];
      let cap = COL_COUNT - rowArr.length;
      if(cap<=0){ r++; continue; }
      if(rc>0){
        const take = Math.min(rc, cap);
        rowArr.push(...Array(take).fill('R'));
        rc -= take;
        cap -= take;
      }
      if(cap>0 && bc>0){
        const take = Math.min(bc, cap);
        rowArr.push(...Array(take).fill('B'));
        bc -= take;
      }
      r++;
    }
  }
  function buildRowsFor(a, b){
    const rows = {};
    let A = a;
    let B = b;

    if(A<=4 && B<=4 && isLevel5BasePattern(A,B)){
      applyLevel5Pattern(rows, 1, A, B, 'R','B');
      return rows;
    }

    if( (A===5 && B>=6 && B<=9) || (B===5 && A>=6 && A<=9) ){
      if(A===5){
        rows[1] = Array(5).fill('R');
        A = 0;
      }else{
        rows[1] = Array(5).fill('B');
        B = 0;
      }
      const extraRows = buildRowsForRest(A,B,2);
      for(const r in extraRows){
        const rr = Number(r);
        if(!rows[rr]) rows[rr]=[];
        rows[rr].push(...extraRows[rr]);
      }
      return rows;
    }
    const restRows = buildRowsForRest(A,B,1);
    return restRows;
  }
  function buildRowsForRest(a, b, baseRow){
    const rows = {};
    let A = a;
    let B = b;

    function placeTen(value, color){
      if(value !== 10) return 0;
      if((color === 'R' && B === 5) || (color === 'B' && A === 5)){
        let r1 = baseRow;
        if(!rows[r1]) rows[r1]=[];
        let r2 = r1+1;
        if(r2>ROW_COUNT) return 0;
        if(!rows[r2]) rows[r2]=[];
        rows[r1].push(...Array(5).fill(color));
        rows[r2].push(...Array(5).fill(color));
        const r3 = r2+1;
        if(r3<=ROW_COUNT){
          if(!rows[r3]) rows[r3]=[];
          const otherColor = (color === 'R') ? 'B' : 'R';
          rows[r3].push(...Array(5).fill(otherColor));
          if(color === 'R') B -= 5;
          else A -= 5;
        }
        return 10;
      }
      let r1 = baseRow;
      while(r1 <= ROW_COUNT && rows[r1] && rows[r1].length>0){
        r1++;
      }
      if(r1 > ROW_COUNT) return 0;
      let r2 = r1+1;
      if(r2>ROW_COUNT) return 0;
      if(!rows[r1]) rows[r1]=[];
      if(!rows[r2]) rows[r2]=[];
      rows[r1].push(...Array(5).fill(color));
      rows[r2].push(...Array(5).fill(color));
      return 10;
    }

    if(A===10){
      const used = placeTen(A,'R');
      A -= used;
    }
    if(B===10){
      const used = placeTen(B,'B');
      B -= used;
    }

    let rowBase = baseRow;
    for(let r=baseRow; r<=ROW_COUNT; r++){
      if(rows[r] && rows[r].length>0){
        rowBase = r + 1;
      }
    }
    if(rowBase > ROW_COUNT) rowBase = ROW_COUNT;

    const aHas5 = A>=5;
    const bHas5 = B>=5;

    if(aHas5 && bHas5){
      let aRem = A-5;
      let bRem = B-5;
      const r1 = rowBase;
      const r2 = rowBase+1;
      if(!rows[r1]) rows[r1]=[];
      if(!rows[r2]) rows[r2]=[];
      rows[r1].push(...Array(5).fill('R'));
      rows[r2].push(...Array(5).fill('B'));
      if(aRem>=0 && bRem>=0 && aRem<=4 && bRem<=4 && isLevel5BasePattern(aRem,bRem)){
        applyLevel5Pattern(rows, rowBase+2, aRem, bRem, 'R','B');
      }else{
        fillSimple(rows, rowBase+2, aRem, bRem);
      }
      return rows;
    }
    if(aHas5 || bHas5){
      const r1 = rowBase;
      if(!rows[r1]) rows[r1]=[];
      let aRem = A;
      let bRem = B;
      if(aHas5){
        rows[r1].push(...Array(5).fill('R'));
        aRem -= 5;
      }else{
        rows[r1].push(...Array(5).fill('B'));
        bRem -= 5;
      }
      const rrA = Math.max(aRem,0);
      const rrB = Math.max(bRem,0);
      if(rrA<=4 && rrB<=4 && isLevel5BasePattern(rrA,rrB)){
        applyLevel5Pattern(rows, rowBase+1, rrA, rrB, 'R','B');
      }else{
        fillSimple(rows, rowBase+1, rrA, rrB);
      }
      return rows;
    }
    fillSimple(rows, rowBase, A, B);
    return rows;
  }

  /* ===== ドット描画 ===== */
  function animateDots(a,b,token,mode='both',groupGapMs=600){
    resetGrid();
    const host=document.getElementById('grid25');
    if(!host) return;

    if(mode==='none'){
      host.classList.add('nodots');
      return;
    }
    host.classList.remove('nodots');

    if(mode==='gridOnly'){
      resetGrid();
      host.classList.remove('nodots');
      return;
    }

    const rows = buildRowsFor(a,b);

    for(let row=1; row<=ROW_COUNT; row++){
      const arr = rows[row] || [];
      for(let col=0; col<arr.length && col<COL_COUNT; col++){
        const color = arr[col];
        const cell = getCell(row, col);
        if(!cell) continue;
        const dot = document.createElement('div');
        dot.className = (color==='R' ? 'dotR' : 'dotB') + ' dotAnim';
        dot.style.animationDelay = (color === 'B' ? groupGapMs : 0) + 'ms';
        cell.appendChild(dot);
      }
    }

    for(let row=1; row<=ROW_COUNT; row++){
      const arr = rows[row] || [];
      if(arr.length < 5) continue;
      const firstColor = arr[0];
      let allSame = true;
      for(let i=0;i<5;i++){
        if(arr[i] !== firstColor){ allSame=false; break; }
      }
      if(!allSame) continue;
      const baseCell = getCell(row, 0);
      if(!baseCell) continue;
      const rope = document.createElement('div');
      rope.className = 'rope-line ' + (firstColor === 'R' ? 'red' : 'blue') + ' dotAnim';
      rope.style.animationDelay = (firstColor === 'B' ? groupGapMs : 0) + 'ms';
      baseCell.appendChild(rope);
    }

    if(mode === 'timedBoth'){
      setTimeout(()=>{
        if(token===qToken) resetGrid();
      }, TIMED_BOTH_DURATION_MS);
    }
  }

  function showGuide(on){
    const host=elements.retryGrid;
    host.classList.toggle('hidden',!on);
    host.setAttribute('aria-hidden',String(!on));
    qToken++;
    if(!on||!state.current){resetGrid();return;}
    // 最初の数を赤、足す数を0.6秒後に青で表示する。
    animateDots(state.current.a,state.current.b,qToken,'both',600);
  }
  function prepareCard(){
    cancelAnimationFrame(frame);
    elements.eqCard.classList.remove('shatter','dangerPulse');
    elements.eqCard.style.setProperty('--eqScale','1');
    elements.eqCard.style.setProperty('--eqOpacity','1');
    elements.eqCard.style.setProperty('--eqBlur','0px');
    state.input='';state.justJudged=false;
    accepting=true;
    setExpr();
    showGuide(state.mode==='guided');
    startedAt=performance.now();
    if(state.mode==='normal')frame=requestAnimationFrame(timerLoop);
  }
  function showProblem(expr,mode='normal'){
    state.current=parseExpr(expr);
    state.mode=mode;
    prepareCard();
  }
  function timerLoop(now){
    if(!state.inGame || state.mode!=='normal' || !accepting)return;
    const duration=BOSSES[state.stage].hit*1000;
    const ratio=Math.max(0,Math.min(1,(now-startedAt)/duration));
    elements.eqCard.style.setProperty('--eqScale',(1+ratio*1.15).toFixed(3));
    elements.eqCard.style.setProperty('--eqOpacity',
      (1-Math.max(0,(ratio-.92)/.08)*.35).toFixed(3));
    elements.eqCard.style.setProperty('--eqBlur',
      (Math.max(0,(ratio-.88)/.12)*3.2).toFixed(2)+'px');
    elements.eqCard.classList.toggle('dangerPulse',ratio>=.82);
    if(ratio>=1){
      onWrong('時間切れ','時間切れ');
      return;
    }
    frame=requestAnimationFrame(timerLoop);
  }

  // ===== 15問／戦の進行 =====
  function nextNormalQuestion(){
    if(!state.inGame)return;
    if(plan.cursor>=DAY_QUESTIONS){
      if(plan.dayWrong.length){beginDayReview();}
      else{nextDay();endWin();}
      return;
    }
    let expr=plan.days[plan.dayIndex][plan.cursor];
    if(expr===WEAK_PLACEHOLDER)expr=materializeWeakQuestion();
    showProblem(expr,'normal');
  }
  function commitNormal(sec,wrong){
    recordPerformance(state.current.expr,sec,wrong);
    plan.cursor++;
    state.normalCount++;
    savePlan();
  }
  function onNormalCorrect(sec){
    accepting=false;cancelAnimationFrame(frame);
    waterAttack();enemyShake();
    commitNormal(sec,false);
    const boss=BOSSES[state.stage];
    if(sec<boss.promotion)state.streak++;
    else state.streak=0;

    if(state.streak>=3){
      if(state.stage<4){
        state.stage++;
        state.streak=0;
      }else{
        state.finalMastered=true;
      }
    }
    updateBoss();
    // 最終問題では水しぶきの余韻を残しつつ、結果画面へ早めに進む。
    const isLast=state.normalCount>=MATCH_QUESTIONS || plan.cursor>=DAY_QUESTIONS;
    delay(afterNormal,isLast?260:420);
  }
  function onWrong(answer,type){
    if(!accepting)return;
    accepting=false;cancelAnimationFrame(frame);
    seMiss();
    if(state.mode==='normal'){
      const sec=(performance.now()-startedAt)/1000;
      logWrong(state.current.expr,answer,type);
      markDayWrong(state.current.expr);
      commitNormal(sec,true);
      state.miss++;
      state.streak=0;
      setBars();screenHit();
      if(state.miss>=MAX_MISS)state.pendingLoss=true;
      state.resumeMode='normal';
    }else{
      // 復習での誤答はHPを減らさず、再びマスありへ戻す。
      state.resumeMode=state.mode==='endday'?'endday':state.resumeMode;
    }
    // 5回目の被弾は解き直し待ちにせず、そのままLOSEを表示。
    if(state.pendingLoss){
      delay(endLose,250);
      return;
    }
    delay(()=>showProblem(state.current.expr,'guided'),420);
  }
  function onReviewCorrect(){
    accepting=false;cancelAnimationFrame(frame);
    waterAttack();
    if(state.mode==='guided'){
      // マスあり正解 → 同じ問題をマスなしで繰り返さず、次へ。
      delay(()=>{
        if(state.resumeMode==='endday')advanceEndDay();
        else afterNormal();
      },420);
      return;
    }
    if(state.mode==='endday'){
      const lastReview=state.reviewIndex+1>=plan.dayWrong.length;
      delay(advanceEndDay,lastReview?260:420);
    }
  }
  function afterNormal(){
    if(!state.inGame)return;
    if(state.pendingLoss){endLose();return;}
    if(plan.cursor>=DAY_QUESTIONS){
      if(plan.dayWrong.length)beginDayReview();
      else{nextDay();endWin();}
    }else if(state.normalCount>=MATCH_QUESTIONS){
      endWin();
    }else{
      nextNormalQuestion();
    }
  }

  // ===== その日の最後の復習（通常45問とは別枠） =====
  function beginDayReview(){
    state.reviewIndex=0;
    state.resumeMode='endday';
    showProblem(plan.dayWrong[0],'endday');
  }
  function advanceEndDay(){
    state.reviewIndex++;
    if(state.reviewIndex>=plan.dayWrong.length){
      nextDay();endWin();
    }else{
      state.resumeMode='endday';
      showProblem(plan.dayWrong[state.reviewIndex],'endday');
    }
  }

  function endWin(){
    const defeated=state.finalMastered?5:state.stage;
    if(defeated===0){endLose();return;}
    plan.bestBoss=Math.max(plan.bestBoss||0,defeated);
    savePlan();
    clearImage.src=CLEAR_IMAGES[defeated];
    clearImage.alt=`CLEAR ${defeated}/5`;
    resultLine.classList.add('hidden');
    state.inGame=false;accepting=false;
    cancelAnimationFrame(frame);
    stopBgm();seClear();
    elements.ovWin.classList.add('show');
  }
  function endLose(){
    document.getElementById('loseRecord').textContent=`BOSS ${state.stage+1} まで とうたつ`;
    state.inGame=false;accepting=false;
    cancelAnimationFrame(frame);
    stopBgm();
    elements.ovLose.classList.add('show');
  }
  function resetAll(){
    sessionToken++;
    elements.ovWin.classList.remove('show');
    elements.ovLose.classList.remove('show');
    elements.fx.innerHTML='';
    state.inGame=true;
    state.input='';state.justJudged=false;
    state.stage=0;state.streak=0;state.miss=0;state.normalCount=0;
    state.pendingLoss=false;state.reviewIndex=0;state.finalMastered=false;
    state.resumeMode='normal';
    updateBoss();startBgm();
    if(plan.cursor>=DAY_QUESTIONS){
      if(plan.dayWrong.length)beginDayReview();
      else{nextDay();nextNormalQuestion();}
    }else{
      nextNormalQuestion();
    }
  }
  document.getElementById('btnAgainWin').addEventListener('click',()=>launch(true));
  document.getElementById('btnAgainLose').addEventListener('click',()=>launch(true));
  document.getElementById('btnBackHome').addEventListener('click',showHome);
  document.getElementById('btnBackHome2').addEventListener('click',showHome);

  // ===== 元の数字テンキー =====
  function typeDigit(k){
    resumeAudio();startBgm();sePress();
    if(!state.inGame || !accepting || state.justJudged)return;
    if(k==='⌫')state.input=state.input.slice(0,-1);
    else{
      if(state.input.length>=2)state.input='';
      state.input+=k;
    }
    setExpr();
    if(state.input==='')return;
    const digits=String(state.current.ans).length;
    if(state.input.length<digits)return;
    state.justJudged=true;
    const correct=Number(state.input)===state.current.ans;
    if(correct){
      if(state.mode==='normal'){
        const sec=(performance.now()-startedAt)/1000;
        if(sec>=BOSSES[state.stage].hit)onWrong('時間切れ','時間切れ');
        else onNormalCorrect(sec);
      }else{onReviewCorrect();}
    }else{
      onWrong(state.input,'誤答');
    }
  }
  const pad=document.getElementById('mini-pad');
  for(const k of ['1','2','3','4','5','6','7','8','9','0','⌫']){
    const b=document.createElement('button');
    b.className='btn mini';b.textContent=k;
    b.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse' && e.button!==0)return;
  e.preventDefault();
  typeDigit(k);
});
    pad.appendChild(b);
  }
  window.addEventListener('keydown',e=>{
    if(!state.inGame)return;
    if(e.key>='0' && e.key<='9')typeDigit(e.key);
    else if(e.key==='Backspace')typeDigit('⌫');
  });

  // ===== 起動 =====
  buildGrid();
  setBars();
  showHome();
  initSync();
})();
