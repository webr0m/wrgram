import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const require=createRequire(new URL('../apps/mobile-ui/package.json',import.meta.url));
const {createServer,build}=await import(pathToFileURL(require.resolve('vite')).href);
const React=await import(pathToFileURL(require.resolve('react')).href);
const {renderToStaticMarkup}=await import(pathToFileURL(require.resolve('react-dom/server')).href);
const server=await createServer({root:join(root,'apps/mobile-ui'),server:{middlewareMode:true},logLevel:'error'});
try{
  const {AndroidCallsPage}=await server.ssrLoadModule('/src/AndroidCallsPage.tsx');
  const {CallLogRow}=await server.ssrLoadModule('/src/CallLogRow.tsx');
  const {AndroidNavigation,AndroidPageHeading}=await server.ssrLoadModule('/src/AndroidShell.tsx');
  const noop=()=>{},run=async()=>undefined;
  const page=renderToStaticMarkup(React.createElement(AndroidCallsPage,{run,ready:true,selfId:'1',activeCall:{active:true,peer:'2',name:'Contacto de prueba',status:'En llamada',connected:true}}));
  const rows=renderToStaticMarkup(React.createElement(React.Fragment,null,...['Un contacto de prueba con un nombre muy largo para la pantalla','Otro contacto'].map((title,index)=>React.createElement(CallLogRow,{key:index,row:{chatId:String(index+2),messageId:'1',title,label:'Llamada de voz perdida',date:1700000000,missed:true,video:false,group:false,duration:0},onCall:noop}))));
  const content=page.replace(/(<ul class="call-log-list"[^>]*>)[\s\S]*?<\/ul>/,`$1${rows}</ul>`);
  const assets=join(root,'apps/mobile-ui/dist/assets');let css='';
  for(const file of await readdir(assets))if(file.endsWith('.css'))css+=await readFile(join(assets,file),'utf8');
  const heading=renderToStaticMarkup(React.createElement(AndroidPageHeading,{title:'Llamadas',back:noop}));
  const nav=renderToStaticMarkup(React.createElement(AndroidNavigation,{page:'calls',unread:0,side:false,navigate:noop,t:text=>text}));
  const palette='--canvas:#0e1621;--surface:#17212b;--text:#f5f5f5;--muted:#90a2b5;--faint:#778899;--accent:#5288c1;--on-accent:#fff;--soft:#1c2b3b;--selected:#1c2b3b;--line:#293849;--input:#17212b;--danger:#e76b7b;--ui-scale:1;--ui-font:system-ui;';
  const html=`<!doctype html><html lang="es"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div class="workspace" data-platform="android" style="${palette}"><main class="feature-page android-calls-page">${heading}${content}</main>${nav}</div></body></html>`;
  const output=resolve(root,'apps/mobile/android/app/build/generated/call-review');await mkdir(output,{recursive:true});await writeFile(join(output,'call-menu.html'),html);
  const fixtureDir=join(root,'apps/mobile-ui/.tools');await mkdir(fixtureDir,{recursive:true});
  const react=(await import(pathToFileURL(require.resolve('@vitejs/plugin-react')).href)).default;
  process.env.NODE_ENV='production'; // The SSR dev server above sets development; keep JSX and React runtimes aligned for this standalone bundle.
  for(const name of ['composer','media','animations','agents']){
  const source=['animations','agents'].includes(name)?`apps/mobile-ui/performance/${name}.tsx`:`scripts/fixtures/${name}-review.tsx`;
  const entry=join(fixtureDir,`${name}-review.tsx`);await writeFile(entry,(await readFile(join(root,source),'utf8')).replaceAll('../../apps/mobile-ui/src/','../src/'));
  const built=await build({root:join(root,'apps/mobile-ui'),configFile:false,plugins:[react()],logLevel:'error',define:{'process.env.NODE_ENV':JSON.stringify('production')},build:{target:'chrome100',write:false,minify:true,sourcemap:false,lib:{entry,formats:['iife'],name:'ComposerReview'}}});
  const chunks=(Array.isArray(built)?built.flatMap(item=>item.output):built.output).filter(item=>item.type==='chunk');if(chunks.length!==1)throw new Error('Expected one isolated composer test bundle');
  const bootstrap=`window.composerRequests=[];window.WRGramNative={onmessage:null,postMessage(raw){const q=JSON.parse(raw);window.composerRequests.push(q);const result=q.method==='bot.commands'?{chatId:q.params.id,commands:[{name:'help',description:'Ayuda del grupo',botId:'5',botName:'Bot de revisión',username:'review_bot'},{name:'rules',description:'Reglas del grupo',botId:'5',botName:'Bot de revisión',username:'review_bot'}]}:true;setTimeout(()=>this.onmessage?.({data:JSON.stringify({id:q.id,result})}),0);}};`;
  const composerHtml=`<!doctype html><html lang="es"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>window.composerErrors=[];window.addEventListener('error',e=>window.composerErrors.push(e.message));window.addEventListener('unhandledrejection',e=>window.composerErrors.push(String(e.reason)));${name==='composer'?bootstrap:''}</script><script>${chunks[0].code.replaceAll('</script','<\\/script')}</script></body></html>`;
  await writeFile(join(output,`${name}-review.html`),composerHtml);
  }
  console.log('Fixtures de llamadas, multimedia, animaciones y agentes generadas desde los componentes reales, solo para androidTest.');
}finally{await server.close();}
