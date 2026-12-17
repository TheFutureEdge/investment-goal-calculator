import {readFileSync,writeFileSync} from 'node:fs'
import {renderGoal} from './widget.js'
const text = name => readFileSync(new URL(name,import.meta.url),'utf8')
const source = [text('index.js'),text('widget.js')].join('\n').replace(/^import .*$/mg,'').replace(/^export /mg,'')
const result = text('template.html').replace('/*STYLES*/',()=>text('widget.css'))
  .replace('<!--APP-->',()=>renderGoal()).replace('/*LOGIC*/',()=>source)
if(process.argv.includes('--check')){
  if(result!==text('demo.html'))throw Error('Rebuild demo.html with npm run build.')
}else writeFileSync(new URL('demo.html',import.meta.url),result)
