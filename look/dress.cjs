// Puts the Fraymus look on the two studio pages. It lies over each page's own styles, which stay as they are.
//   node look/dress.cjs          dresses both built pages again after a change in this folder. Needs nothing installed.
// Both build scripts call dress(), so a rebuilt page has the look too. undress() gives the page back as it was.
const fs=require('fs'),path=require('path')
const START='/* the Fraymus look starts */',END='/* the Fraymus look ends */',LIGHT='<script id="fraymus-light">'
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8')
const kit=()=>read('fraymus.css').replace(/url\('(fonts\/[^']+)'\)/g,(_,f)=>"url('data:font/woff2;base64,"+fs.readFileSync(path.join(__dirname,f)).toString('base64')+"')")
function cut(text,from,to){const a=text.indexOf(from);if(a<0)return text;const b=text.indexOf(to,a);if(b<0)throw Error('The look has a start and no end');return text.slice(0,a)+text.slice(b+to.length)}
function halves(page){const at=page.indexOf('</head>');if(at<0)throw Error('Expected a page with a head');return [page.slice(0,at),page.slice(at)]}
function undress(page){const [head,rest]=halves(page);return cut(cut(head,START,END),LIGHT,'</script>')+rest}
function dress(page,sheet){
 const [head,rest]=halves(undress(page)),at=head.lastIndexOf('</style>')
 if(at<0||head.indexOf('</style>')!==at)throw Error('Expected one style sheet in the page')
 return head.slice(0,at)+START+'\n'+kit()+read(sheet)+END+'</style>'+LIGHT+read('light.js')+'</script>'+head.slice(at+8)+rest
}
module.exports={dress,undress}
if(require.main===module)for(const [file,sheet] of [['engine/Fraymus Character Studio.html','character-look.css'],['Pi Portrait Studio.html','portrait-look.css']]){
 const at=path.join(__dirname,'..',file),page=fs.readFileSync(at,'utf8'),next=dress(page,sheet)
 if(undress(next)!==undress(page))throw Error('The page itself would change')
 fs.writeFileSync(at,next);console.log('Dressed',file)
}
