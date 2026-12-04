import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const require=createRequire(new URL('../apps/mobile-ui/package.json',import.meta.url));
const {createServer}=await import(pathToFileURL(require.resolve('vite')).href);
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
  console.log('Fixture de llamadas generado desde los componentes y el CSS reales, solo para androidTest.');
}finally{await server.close();}
