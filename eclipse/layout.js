// One fictional project across both demos. All actions are local to this page.
const tasks = [
  {name:'Longer bios', agent:'Claude Code', repo:'Web', file:'Bio.tsx', color:'#83b6aa',
    prompt:'Allow 160 characters in bios.', action:'Edit(Bio.tsx)', note:'I updated the form and API. I’ll run the tests.'},
  {name:'Fix sign-in', agent:'Codex', repo:'Web', file:'login.ts', color:'#d3869b',
    prompt:'Keep me signed in after a refresh.', action:'Read login.ts', note:'I found the missing session check.'},
  {name:'Speed up search', agent:'Claude Code', repo:'API', file:'search.ts', color:'#b4c66c',
    prompt:'Speed up profile search.', action:'Read(search.ts)', note:'I’ll cache recent queries.'},
  {name:'Retry uploads', agent:'Codex', repo:'iOS', file:'Upload.swift', color:'#89ade1',
    prompt:'Retry uploads after a dropped connection.', action:'Read Upload.swift', note:'I’ll retry when the phone reconnects.'},
  {name:'Add dark mode', agent:'Claude Code', repo:'iOS', file:'Theme.swift', color:'#b59adc',
    prompt:'Match the system theme.', action:'Read(Theme.swift)', note:'I’ll use the system setting.'}
]
const files = [
  {repo:'Web', name:'Bio.tsx', line:'const maxLength = ', code:[
    'export function Bio() {',
    '  const maxLength = 160',
    '',
    '  return (',
    '    <textarea',
    '      name="bio"',
    '      maxLength={maxLength}',
    '    />',
    '  )',
    '}'
  ]},
  {repo:'API', name:'profile.ts', line:'const bioLimit = ', code:[
    'export function validateBio(bio: string) {',
    '  const bioLimit = 160',
    '',
    '  if (bio.length > bioLimit) {',
    '    throw new Error("Bio too long")',
    '  }',
    '',
    '  return bio',
    '}'
  ]}
]
const feature = phone => document.querySelector((phone ? '.more.phone' : '.more.desktop')+' .feature')
const publishedRoutes=document.body.hasAttribute('data-routes')
const isPhone = () => ['#iphone','#iphone-demo'].includes(location.hash) ||
  (publishedRoutes && location.pathname.startsWith('/iphone/') && !['#mac','#demo'].includes(location.hash))
for(const button of document.querySelectorAll('.try')){
  button.onclick=()=>{
    const target=feature(isPhone())
    prepareDemo(isPhone()?phone:mac)
    target.focus({preventScroll:true})
    target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})
  }
}
function switchPlatform(){
  document.body.classList.toggle('on-iphone',isPhone())
  if(publishedRoutes){
    document.querySelector('link[rel="canonical"]').href='https://thenoonlight.com/'+(isPhone()?'iphone/':'')
  }
  document.title=isPhone()?'Noon for iPhone — Reply to Claude Code and Codex remotely':'Noon for Mac — Run Claude Code and Codex in parallel'
  document.querySelectorAll('nav[aria-label="Platform"] a').forEach(a=>{
    a.setAttribute('aria-current',(a.dataset.platform||a.hash.slice(1))===(isPhone()?'iphone':'mac')?'page':'false')
  })
}
switchPlatform()
// Skip transitions on first paint, including direct links to the iPhone page.
requestAnimationFrame(()=>requestAnimationFrame(()=>document.body.classList.add('ready')))
// The export has crawlable routes. Keep the same transitions and demo state on navigation.
if(publishedRoutes){
  for(const link of document.querySelectorAll('[data-platform]')){
    link.addEventListener('click',event=>{
      if(event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return
      event.preventDefault()
      if(link.href!==location.href)history.pushState(null,'',link.href)
      syncPage()
      window.scrollTo(0,0)
    })
  }
  window.addEventListener('popstate',syncPage)
}
window.addEventListener('hashchange',syncPage)

let decision = null
let selectedFile = 0
const merged = new Set()
const mac = {section:feature(false), tab:'map', selected:null, compactPhone:false}
const phone = {section:feature(true), tab:'card', selected:0}
const compact = matchMedia('(max-width: 850px), (max-height: 500px) and (orientation: landscape)')

function status(id) {
  if(id !== 0 || decision === 'yes') return 'Working'
  return decision === 'no' ? 'Claude ready' : 'Needs approval'
}

function terminal(id) {
  const task = tasks[id]
  const approval = `<div class="permission">Bash command<br><strong>npm test</strong></div>
    Do you want to proceed?
    <button class="answer" data-choice="yes" aria-pressed="true">1. Yes</button>
    <button class="answer" data-choice="no" aria-pressed="false">2. No</button>`
  let output = `<div class="activity">Editing ${task.file}</div><span class="caret">Working…</span>`
  if(id === 0){
    output = approval
    if(decision === 'yes') output = '<div class="activity">Bash(npm test)</div><span class="caret">Running tests…</span>'
    if(decision === 'no') output = '<div>Command declined.</div><span class="caret">❯ </span>'
  }
  return `<div class="shell">
    <div class="prompt">❯ ${task.prompt}</div>
    <div class="activity">${task.action}</div>
    <div>${task.note}</div>${output}
  </div>`
}

function rail(){
  const needsReply = !decision
  const order=decision==='no'?[1,2,3,4,0]:[0,1,2,3,4]
  const rows = order.map(id=>{
    const task=tasks[id]
    const waiting = id===0 && needsReply
    let label = status(id)
    if(id===0 && decision==='yes') label = 'Running tests…'
    if(id!==0) label = task.file
    let group=''
    if(waiting) group='Needs you　1'
    if(id===0 && decision) group=decision==='yes'?'Working　5':'Finished　1'
    if(id===1 && decision!=='yes') group='Working　4'
    return `${group?'<div class="group">'+group+'</div>':''}
      <button class="task ${waiting?'waiting':''}" data-open="${id}" aria-pressed="${id===mac.selected}" style="--agent:${task.color}">
        <b>${task.name}</b>
        <span>${task.agent} · ${task.repo}${id===0?' + API':''}</span>
        <span>${label}</span>
      </button>`
  }).join('')
  return `<div class="rail"><strong>Agents</strong>${rows}</div>`
}

// A repository holds frames of file tiles. Agent colours match the sidebar.
function fileGrid(label,x,y,cols,rows,agentId,marked){
  const task = tasks[agentId]
  const tiles = Array.from({length:cols*rows},(_,i)=>{
    const fill = i===marked ? task.color : '#554f44'
    return `<rect x="${10+i%cols*17}" y="${31+Math.floor(i/cols)*17}" width="15" height="15" rx="2" fill="${fill}" opacity="${.63+(i*7%4)*.1}"/>`
  })
  const waiting = agentId===0 && !decision
  const token = task ? `<g transform="translate(${17.5+marked%cols*17} ${38.5+Math.floor(marked/cols)*17})"
      class="token" data-token="${agentId}" role="button" tabindex="0" aria-label="Open ${task.name} in ${task.file}">
      <circle r="21" fill="transparent"/>
      <circle class="${status(agentId)==='Working'?'pulse':''}" r="12" stroke="${task.color}" stroke-width="1.8" fill="#171511"/>
      <circle r="7.5" stroke="#f6edd6" fill="${task.color}" stroke-width="1.7"/>
      ${waiting?'<circle r="6" cx="10" cy="-10" fill="#efb254" stroke="#161612" stroke-width="2"/>':''}
    </g>` : ''
  return `<g transform="translate(${x} ${y})">
      <rect width="${cols*17+18}" height="${rows*17+39}" rx="7" stroke="#4d4434" fill="#181511"/>
      <text x="10" y="22" fill="#ebdbb2" font-size="16" font-weight="600">${label}</text>
      ${tiles.join('')}${token}
    </g>`
}

function liveMap(){
  const repos = [
    {name:'Web',x:10,y:9,width:488,height:205,
      path:'M202 116h48v-9h42 M202 116h48v57h103',
      grids:[['Profile',16,43,10,6,0,24],['Auth',292,26,9,4,1,22],['UI',353,142,5,1]]},
    {name:'API',x:10,y:228,width:215,height:236,
      path:'M100 113v20h40v23',
      grids:[['Routes',15,33,9,3,2,14],['Profiles',66,152,7,2]]},
    {name:'iOS',x:238,y:228,width:260,height:236,
      path:'M94 115v23h80v13',
      grids:[['Photos',16,31,9,3,3,11],['Settings',85,151,8,2,4,6]]}
  ]
  return `<div class="file-map">
    <svg viewBox="0 0 508 474" role="group" aria-label="Five agents across the Web, API and iOS repositories">
      ${repos.map(repo=>`<g transform="translate(${repo.x} ${repo.y})">
        <rect width="${repo.width}" height="${repo.height}" rx="11" stroke="#423b30" fill="#12100e"/>
        <text x="16" y="23" font-weight="600" font-size="18" fill="#ebdbb2">⌄　${repo.name}</text>
        <path d="${repo.path}" stroke="#b6a079" stroke-width="2" fill="none"/>
        ${repo.grids.map(grid=>fileGrid(...grid)).join('')}
      </g>`).join('')}
    </svg>
    <div class="map-tip" hidden></div>
  </div>`
}

function mapWindow(){
  const task = tasks[mac.selected]
  const inspector = task ? `<div class="inspector">
    <div class="task-head"><i style="background:${task.color}"></i>${task.name}<span>${status(mac.selected)}</span>
      <button data-close aria-label="Back to map">×</button>
    </div>
    <div class="pane-title"><strong>Terminal</strong><span>${task.repo} · ${task.agent}</span></div>
    ${terminal(mac.selected)}
    ${mac.selected===0 && !decision?'<button class="confirm" data-return>Confirm Yes ↵</button>':''}
  </div>` : liveMap()
  return `<div class="mac-window">
    <div class="toolbar"><i></i><i></i><i></i><b>All projects</b>Noon
      ${decision?'':'<button data-open="0">Attention (1)</button>'}
    </div>
    <div class="workspace">${rail()}${inspector}</div>
  </div>`
}

function editor(){
  const file = files[selectedFile]
  const lines=file.code.map((line,i)=>{
    const escaped=line.replaceAll('<','&lt;').replaceAll('>','&gt;')
    const highlighted=escaped.replace(/\b(export|function|const|return|throw|if|new)\b/g,'<em>$1</em>')
      .replace(/\b(160)\b/g,'<b>$1</b>').replace(/(".*")/g,'<strong>$1</strong>')
    return `<div${i===1?' class="changed-line"':''}><span>${i+1}</span>${highlighted}</div>`
  }).join('')
  return `<div class="editor">
    <div class="code-path">${file.repo}　›　src　›　${file.name}</div>
    <div class="code-lines">${lines}</div>
    <div class="code-foot">Spaces: 2　 UTF-8　 TypeScript</div>
  </div>`
}

function review(){
  const file = files[selectedFile]
  if(merged.has(selectedFile)){
    return `<div class="diff"><b>${file.repo}</b>
      <div class="check">✓　Merged into main</div>
      <div>${merged.size===2?'Both repos now support longer bios.':'The other repo is ready for review.'}</div>
      <button class="confirm" ${merged.size===2?'data-reset-merge':'data-file="'+(1-selectedFile)+'"'}>
        ${merged.size===2?'Replay demo':'Review '+files[1-selectedFile].repo+' →'}
      </button></div>`
  }
  return `<div class="diff">
    <b>On this task’s branch</b>
    <div>Your branch is ahead of 'main' by 1 commit.</div>
    <div class="check">✓　Merges cleanly into 'main'. <button data-merge>Merge…</button></div>
    <div class="filename">M　src/${file.name} <span>+1 <em>−1</em></span></div>
    <div class="patch"><del>−　${file.line}80</del><ins>+　${file.line}160</ins></div>
  </div>`
}

function codeWindow(){
  const editing = mac.tab==='editor'
  const tabs=files.map((file,i)=>`<button data-file="${i}" aria-pressed="${i===selectedFile}">${editing?file.name:file.repo}</button>`).join('')
  return `<div class="mac-window code-window">
    <div class="toolbar"><i></i><i></i><i></i><b>Longer bios</b>Claude Code · ${merged.size===2?'Merged':'Finished'}</div>
    <div class="file-tabs">${tabs}<button data-switch="${editing?'changes':'editor'}">${editing?'View changes':'Open file'} →</button></div>
    ${editing?editor():review()}
  </div>`
}
function keyboard(){
  const keycaps = letters => Array.from(letters, letter => `<span class="keycap">${letter}</span>`).join('')
  return `<div class="keys" role="group" aria-label="Demo keyboard">
    <div class="key-tools">
      <span aria-hidden="true">esc</span><span aria-hidden="true">ctrl</span><span aria-hidden="true">tab</span>
      <div class="key-arrows">
        <button data-arrow="yes" aria-label="Select Yes">↑</button>
        <button data-arrow="no" aria-label="Select No">↓</button>
      </div>
    </div>
    <div class="key-row" aria-hidden="true">${keycaps('QWERTYUIOP')}</div>
    <div class="key-row key-row-middle" aria-hidden="true">${keycaps('ASDFGHJKL')}</div>
    <div class="key-row" aria-hidden="true">
      <span class="keycap modifier">⇧</span>${keycaps('ZXCVBNM')}<span class="keycap modifier">⌫</span>
    </div>
    <div class="key-row key-row-bottom">
      <span class="keycap modifier" aria-hidden="true">123</span>
      <span class="keycap space-key" aria-hidden="true">space</span>
      <button class="keycap return-key" data-return aria-label="Return, confirm Yes">return</button>
    </div>
  </div>`
}

function taskList(){
  const order=decision==='no'?[1,2,3,4,0]:[0,1,2,3,4]
  return `<div class="ios-title">MacBook Pro</div>
    <div class="live"><i></i> Live</div>
    <div class="ios-list">${order.map(id=>`<button data-task="${id}" class="${status(id)==='Needs approval'?'pending':''}">
      <b>${tasks[id].name}</b><span><i></i><em>${status(id)}</em> · ${tasks[id].repo} · ${tasks[id].agent}</span>
    </button>`).join('')}</div>`
}
function lockScreen(){
  const waiting = !decision
  const count = decision==='no'?4:5
  return `<div class="clock">9:41</div>
    <div class="live-card ${waiting?'pending':''}">
      <button class="notice" data-task="${waiting?0:'all'}">
        ${waiting?'<b>!</b><span>Longer bios<em>Needs approval</em><small>MacBook Pro · 4 working</small></span>':
          '<b>'+count+'</b><span>agents working<small>MacBook Pro</small></span>'}
      </button>
      <span class="counts">${Array.from({length:waiting?5:count},()=>'<i></i>').join('')}</span>
      ${[1,2].map(id=>`<button class="secondary" data-task="${id}"><i></i>${tasks[id].name}<span>Working</span></button>`).join('')}
    </div>`
}
function phoneTerminal(index){
  return `<div class="phone-head">
      <button data-back aria-label="Back to tasks">‹</button>
      <div>${tasks[index].name}<span>${status(index)}</span></div>
      <span>ᴀA</span>
    </div>
    ${terminal(index)}
    ${index===0&&!decision?keyboard():''}`
}
function handset(){
  const page = phone.tab
  const screen = page==='tasks'?taskList():page==='card'?lockScreen():phoneTerminal(phone.selected)
  return `<div class="mobile-preview"><div class="handset ${page}">
    <div class="system"><b>${page==='card'?'':'9:41'}</b><i></i><span>▮▮▮　▰</span></div>
    ${screen}
    <div class="home-bar"></div>
  </div></div>`
}

function caption(view){
  if(view.tab==='editor') return 'Claude updated both files. Fine-tune the code in Noon’s built-in editor.'
  if(view.tab==='changes'){
    if(merged.size===2) return 'Both changes are on main. The other agents’ work stayed separate.'
    if(merged.size===1) return merged.has(1)?'API merged. Review the web app when you’re ready.':'Web merged. Review the API when you’re ready.'
    return 'One task changed two repos. Merge the API now and the web app later.'
  }
  if(view===mac && mac.selected!==null) return 'Switch tasks without hunting through terminal tabs.'
  if(decision){
    return (decision==='yes'?'Tests started.':'Command declined.')+' The other agents kept working.'
  }
  if(view===mac && compact.matches && !mac.compactPhone) return 'Claude Code needs approval. Codex keeps working.'
  if(phone.tab==='tasks') return 'The agent waiting for you is at the top.'
  if(phone.tab==='terminal'){
    if(phone.selected!==0) return 'This is the same terminal you left on your Mac.'
    return 'Choose Yes or No, then press return on the iPhone.'
  }
  return 'Claude Code needs approval. Tap the alert on the iPhone.'
}
function render(view){
  const section=view.section
  const stage=section.querySelector('.stage')
  const mapView=view===mac && view.tab==='map'
  const tab=section.querySelector('[data-demo="'+view.tab+'"]')
  section.querySelectorAll('[data-demo]').forEach(button=>{
    const active=button===tab
    button.setAttribute('aria-selected',active)
    button.tabIndex=active?0:-1
  })
  section.querySelector('.panel').setAttribute('aria-labelledby',tab.id)
  const note=section.querySelector('.demo-note')
  note.textContent=caption(view)
  if(view===phone) section.querySelector('h2').textContent=decision?'You’re caught up.':'Your agent needs you.'
  const showReplay=decision && (mapView || view===phone)
  section.querySelector('.restart').hidden=!showReplay
  section.querySelector('.swap').hidden=!(mapView && compact.matches)
  if(mapView) {
    section.querySelector('.swap').textContent=mac.compactPhone?'← Back to Mac':decision?'See iPhone →':'Answer on iPhone →'
    stage.className='stage paired'
    stage.innerHTML=compact.matches?(mac.compactPhone?handset():mapWindow()):mapWindow()+handset()
  }else{
    stage.className='stage '+(view===phone?'standalone':'wide')
    stage.innerHTML=view===phone?handset():codeWindow()
  }
}
function changeView(view,tab){
  view.tab=tab
  view.selected=view===phone?0:null
  if(view===mac){
    mac.compactPhone=false
    if(tab==='map')phone.tab='card'
    if(tab==='changes')selectedFile=1
  }
  render(view)
}
function respond(choice){
  decision=choice
  mac.selected=null
  mac.compactPhone=false
  render(isPhone()?phone:mac)
}
function openMerge(stage){
  const dialog=document.createElement('dialog')
  const name=files[selectedFile].repo
  dialog.setAttribute('aria-label','Example merge in '+name)
  dialog.innerHTML=`<form method="dialog"><b>Merge into main</b><p>Longer bios · ${name}</p>
    <div class="check">Merges cleanly into 'main'.</div>
    <button value="cancel">Cancel</button><button value="merge">Merge</button></form>`
  stage.querySelector('.mac-window').append(dialog)
  dialog.onclose=()=>{
    if(dialog.returnValue==='merge'){
      merged.add(selectedFile)
      render(mac)
      stage.querySelector('.confirm').focus({preventScroll:true})
    }
    dialog.remove()
  }
  dialog.showModal()
}

function setup(view){
  const {section}=view
  const strip=section.querySelector('.strip')
  const buttons=[...strip.children]
  const panel=section.querySelector('.panel')
  const stage=panel.querySelector('.stage')
  const controls=document.createElement('div')
  controls.className='demo-controls'
  controls.innerHTML='<button class="swap" hidden></button><button class="restart" hidden>↻ Replay demo</button>'
  panel.append(controls)
  // On a short screen a device swap can leave the new controls above the viewport.
  function revealStage(){
    if(!compact.matches)return
    const rect=stage.getBoundingClientRect()
    if(rect.top < 0 || rect.bottom > innerHeight){
      const target=rect.height>innerHeight?stage.querySelector('.keys,.confirm')||stage:stage
      target.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})
    }
  }
  controls.querySelector('.swap').onclick=()=>{
    mac.compactPhone=!mac.compactPhone
    mac.selected=null
    phone.tab='card'
    render(mac)
    revealStage()
  }
  controls.querySelector('.restart').onclick=()=>{
    decision=null
    mac.compactPhone=false
    mac.selected=null
    phone.selected=0
    phone.tab='card'
    render(view)
    section.querySelector('[aria-selected=true]').focus({preventScroll:true})
  }
  strip.setAttribute('role','tablist')
  panel.id=view===phone?'phone-preview':'mac-preview'
  panel.setAttribute('role','tabpanel')
  buttons.forEach((b,i)=>{
    b.id='tab-'+b.dataset.demo
    b.setAttribute('role','tab')
    b.setAttribute('aria-controls',panel.id)
    b.onclick=()=>changeView(view,b.dataset.demo)
    b.onkeydown=e=>{
      const next={ArrowLeft:(i+buttons.length-1)%buttons.length,ArrowRight:(i+1)%buttons.length,Home:0,End:buttons.length-1}[e.key]
      if(next===undefined)return
      e.preventDefault()
      buttons[next].focus()
      buttons[next].click()
    }
  })
  function showTip(id){
    const tip=stage.querySelector('.map-tip')
    if(!tip)return
    const task=tasks[id]
    tip.hidden=!task
    if(task){
      tip.textContent=task.name+' · '+task.file
      tip.style.borderColor=task.color
    }
  }
  stage.onpointerover=e=>showTip(e.target.closest('.token')?.dataset.token)
  stage.onpointerleave=()=>showTip()
  stage.onfocusin=e=>showTip(e.target.dataset.token)
  stage.onfocusout=()=>showTip()
  stage.onkeydown=e=>{
    if(e.key==='Escape')showTip()
    if(e.target.matches('.answer')&&['ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault()
      const option=e.target.closest('.shell').querySelector(`[data-choice="${e.key==='ArrowUp'?'yes':'no'}"]`)
      option.click()
      option.focus()
    }
    if(e.target.matches('.token')&&['Enter',' '].includes(e.key)){
      e.preventDefault()
      e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))
    }
  }
  stage.onclick=e=>{
    const b=e.target.closest('button,[data-token]')
    if(!b)return
    const {task,token,open,arrow,choice,file}=b.dataset
    const device=b.closest('.handset,.inspector')
    let focus
    if(task!==undefined || b.hasAttribute('data-back')){
      phone.tab=task===undefined||task==='all'?'tasks':'terminal'
      phone.selected=phone.tab==='tasks'?0:Number(task)
      mac.selected=null
      focus=phone.tab==='tasks'?'[data-task]':'[data-back]'
    }else if(token!==undefined||open!==undefined){
      mac.selected=Number(token??open)
      focus='[data-close]'
    }else if(b.hasAttribute('data-close')){
      focus='[data-open="'+mac.selected+'"]'
      mac.selected=null
    }else if(arrow){
      device.querySelector(`[data-choice="${arrow}"]`).click()
      return
    }else if(choice){
      device.querySelectorAll('.answer').forEach(option=>option.setAttribute('aria-pressed',option===b))
      const confirm=device.querySelector('[data-return]')
      if(confirm.classList.contains('return-key'))confirm.setAttribute('aria-label','Return, confirm '+choice)
      if(confirm.classList.contains('confirm'))confirm.textContent='Confirm '+(choice==='yes'?'Yes':'No')+' ↵'
      return
    }else if(b.hasAttribute('data-return')){
      respond(device.querySelector('.answer[aria-pressed=true]').dataset.choice)
      section.querySelector('.restart').focus({preventScroll:true})
      return
    }else if(b.dataset.switch){
      view.tab=b.dataset.switch
      section.querySelector('[data-demo="'+view.tab+'"]').focus({preventScroll:true})
    }else if(file!==undefined){
      selectedFile=Number(file)
      focus='[data-file="'+file+'"]'
    }else if(b.hasAttribute('data-reset-merge')){
      merged.clear()
      selectedFile=1
      focus='[data-file="1"]'
    }else if(b.hasAttribute('data-merge')){
      openMerge(stage)
      return
    }else return
    render(view)
    if(focus) stage.querySelector(focus)?.focus({preventScroll:true})
    if(task!==undefined||open!==undefined||token!==undefined)revealStage()
  }
}

function prepareDemo(view){
  if(view.prepared)return
  view.prepared=true
  setup(view)
  render(view)
}
function syncPage(){
  switchPlatform()
  const active=isPhone()?phone:mac
  if(active.prepared)render(active)
  else if(location.hash.endsWith('demo'))prepareDemo(active)
}
compact.addEventListener('change',()=>{if(mac.prepared)render(mac)})
if('IntersectionObserver' in window){
  const near=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting)continue
      prepareDemo(mac.section.contains(entry.target)?mac:phone)
      near.unobserve(entry.target)
    }
  })
  for(const view of [mac,phone]){
    near.observe(view.section.querySelector('.panel'))
    view.section.addEventListener('focusin',()=>prepareDemo(view),{once:true})
  }
}else{
  prepareDemo(mac)
  prepareDemo(phone)
}
if(location.hash.endsWith('demo'))prepareDemo(isPhone()?phone:mac)

// A phone can't run the Mac installer. Offer a portable release link and keep
// the direct ZIP available, including when scripting or sharing is disabled.
function setupDownloads(){
  document.body.classList.add("enhanced")
  const mobile=matchMedia('(max-width:850px),(pointer:coarse)')
  const dialog=document.querySelector('#handoff')
  const release=document.querySelector('footer a').href
  const copy=dialog.querySelector('[data-copy]')
  const share=dialog.querySelector('[data-share]')
  const link=dialog.querySelector('input')
  link.value=release
  dialog.querySelector('.direct').href=document.querySelector('.desktop .cta').href
  if(navigator.share){
    share.hidden=false
    share.onclick=async()=>{
      try{await navigator.share({title:'Noon for Mac',url:release})}
      catch(error){if(error.name!=='AbortError')share.hidden=true}
    }
  }
  copy.setAttribute('aria-live','polite')
  copy.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(release)
      copy.textContent='Link copied'
    }catch{
      link.hidden=false
      link.focus()
      link.select()
      copy.textContent='Select and copy the link'
    }
  }
  const downloads=Array.from(document.querySelectorAll('.desktop .cta'),anchor=>{
    const button=document.createElement('button')
    button.className='cta'
    button.setAttribute('aria-haspopup','dialog')
    button.append(anchor.querySelector('svg').cloneNode(true),'Get for Mac')
    button.onclick=()=>{
      link.hidden=true
      copy.textContent='Copy link'
      dialog.showModal()
    }
    return {anchor,button}
  })
  const source=document.querySelector('.intro .phone .cta')
  const sourceLabel=source.textContent
  function update(){
    for(const {anchor,button} of downloads){
      if(mobile.matches)anchor.replaceWith(button)
      else button.replaceWith(anchor)
    }
    source.textContent=mobile.matches?'iPhone source ↓':sourceLabel
    for(const group of document.querySelectorAll('.actions')){
      const demo=group.querySelector('.try')
      if(mobile.matches)group.prepend(demo)
      else group.append(demo)
    }
  }
  update()
  mobile.addEventListener('change',update)
}
setupDownloads()
