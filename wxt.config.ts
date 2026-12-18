import { defineConfig } from 'wxt'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import fs from 'node:fs'
export default defineConfig({
  modules:['@wxt-dev/module-react'],
  manifest:{
    name:'网申助手',description:'在本机管理简历，填写网申并记录成功投递的岗位。最终由你提交。',
    minimum_chrome_version:'116',
    permissions:['activeTab','scripting','sidePanel','contextMenus','storage'],
    action:{default_title:'打开网申助手'},
    icons:{16:'icon/16.png',32:'icon/32.png',48:'icon/48.png',128:'icon/128.png'},
  },
  vite:()=>({plugins:[tailwindcss() as any],build:{chunkSizeWarningLimit:1100}}),
  hooks:{
    'build:done'(wxt){
      for(const name of ['cmaps','standard_fonts']){
        fs.cpSync(path.resolve('node_modules/pdfjs-dist',name),path.resolve(wxt.config.outDir,name),{recursive:true})
      }
    }
  }
})
