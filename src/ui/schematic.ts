import type { FactoryEngine, Display } from '../engine/production.js';
import { rig } from '../engine/mechanics.js';

const svgNS='http://www.w3.org/2000/svg';
const glyphs={
  feed:'M2 3h20l-5 8v9H7v-9Zm4 3h2m5 0h3m-6 7h3',ramp:'M3 19 21 9v10Zm3-8a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  relay:'M12 3v3m0 0 6 12m-6-12-5 12m9 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M5 18h4',
  belt:'M5 7h14a4 4 0 0 1 0 8H5a4 4 0 0 1 0-8Zm1 2v3m12-3v3M5 18h14',
  gears:'M12 3v3m0 12v3M3 12h3m12 0h3M5 5l2 2m10 10 2 2m0-14-2 2M7 17l-2 2m13-7a6 6 0 1 0-12 0 6 6 0 1 0 12 0Zm-4 0a2 2 0 1 0-4 0 2 2 0 1 0 4 0Z',
  counterweight:'M3 21V4h18v17M12 4v5m-6 5h12v5H6Zm6-5L6 14m6-5 6 5',
  spring:'M3 18h3l3-12 4 12 3-12 3 12h2',route:'M3 12h8m0 0 7-7m-7 7 7 7M15 5h3v3m-3 11h3v-3',
  assembly:'M4 20h16m-14-3V8h12v9ZM3 8h18M10 4h4v4m-2 3v4',paint:'M6 4h12v6H6Zm6 6v3m-5 4 2-2m3 2v3m3-5 2 2',
  sensor:'M3 12h3l3-6 4 12 3-6h5M4 21h16',package:'M4 8l8-5 8 5v10l-8 4-8-4Zm0 0 8 4 8-4m-8 4v10m-3-17 8 4',
  dispatch:'M3 4v15h13M10 8l9 9m-4 0h4v-4',
};
function el<K extends keyof SVGElementTagNameMap>(name:K,attributes:Record<string,string|number>){
  const node=document.createElementNS(svgNS,name);
  for(const [key,value] of Object.entries(attributes))node.setAttribute(key,String(value));
  return node;
}
type Entry={group:SVGGElement;status:SVGTextElement;bar:SVGRectElement;part:SVGPathElement;dot:SVGCircleElement};

export class Schematic {
  private entries=new Map<string,Entry>();
  private columns=0;
  private topology='';
  private engine:FactoryEngine|null=null;
  private selected='ramp';
  private wheel:SVGCircleElement;
  private lever:SVGPathElement;
  private coil:SVGPathElement;
  private marker:SVGCircleElement;
  constructor(private svg:SVGSVGElement,private detail:SVGSVGElement,private change:(id:string)=>void){
    this.wheel=el('circle',{r:9,fill:'#b56443',stroke:'#623a2a','stroke-width':2});
    this.lever=el('path',{d:'M266 101l59-1',fill:'none',stroke:'#4c6a5e','stroke-width':7,'stroke-linecap':'round'});
    this.coil=el('path',{fill:'none',stroke:'#a87d45','stroke-width':2});
    this.marker=el('circle',{cx:266,cy:101,r:5,fill:'#29493f'});
    const obs=new ResizeObserver(()=>{if(this.engine)this.layoutIfNeeded(this.engine);});
    obs.observe(svg.parentElement!);
  }
  layoutIfNeeded(engine:FactoryEngine){
    this.engine=engine;
    const columns=this.svg.parentElement!.clientWidth<510?3:5;
    if(this.topology===engine.topology.id&&this.columns===columns)return;
    this.topology=engine.topology.id;this.columns=columns;
    const layer=el('g',{}),links=el('g',{}),positions=new Map<string,[number,number]>();
    this.entries.clear();
    const nodes=engine.topology.nodes,w=150,h=77,separation=15;
    for(const [i,n] of nodes.entries()){
      const row=Math.floor(i/columns),column=row%2?columns-1-i%columns:i%columns;
      positions.set(n.id,[13+column*(w+separation),12+row*(h+17)]);
    }
    const graph=engine.topology.edges.filter(e=>e.kind!=='resource'&&e.kind!=='rework');
    for(const edge of graph){
      const [x,y]=positions.get(edge.from)!, [a,b]=positions.get(edge.to)!;
      const line=y===b?el('path',{d:`M${x+w/2},${y+38}H${a+w/2}`}):el('path',{d:`M${x+w/2},${y+40}v${h-40+8}H${a+w/2}V${b+38}`});
      line.setAttribute('class','link '+edge.kind);links.append(line);
    }
    for(const [i,n] of nodes.entries()){
      const [x,y]=positions.get(n.id)!;
      const group=el('g',{transform:`translate(${x} ${y})`,'data-node':n.id,role:'button',tabindex:'0','aria-label':n.name,'aria-pressed':String(this.selected===n.id)});
      const frame=el('rect',{class:'node-card',width:w,height:h,rx:5});
      const index=el('text',{class:'node-number',x:10,y:15});index.textContent=String(i+1).padStart(2,'0');
      const part=el('path',{d:glyphs[n.family],class:'glyph',transform:'translate(13 23) scale(1.05)'});
      const text=el('text',{class:'node-title',x:44,y:28});
      const words=n.name.split(' ');const lines:string[]=[];
      let line='';
      for(const token of words){if(line&&line.length+token.length>15){lines.push(line);line='';}line+=(line?' ':'')+token;}
      lines.push(line);
      for(const [j,l] of lines.entries()){const t=el('tspan',{x:44,dy:j?13:0});t.textContent=l;text.append(t);}
      const status=el('text',{class:'node-status',x:11,y:66});status.textContent='idle';
      const bar=el('rect',{class:'node-progress',x:10,y:h-7,width:0,height:2});
      const dot=el('circle',{class:'node-dot',cx:w-12,cy:13,r:4});
      group.append(frame,index,part,text,status,bar,dot);
      group.addEventListener('click',()=>this.change(n.id));
      group.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();this.change(n.id);}});
      layer.append(group);this.entries.set(n.id,{group,status,bar,part,dot});
    }
    this.svg.setAttribute('viewBox',`0 0 ${columns*(w+separation)+12} ${Math.ceil(nodes.length/columns)*(h+17)+5}`);
    this.svg.replaceChildren(links,layer);
  }
  select(node:string){this.selected=node;}
  draw(engine:FactoryEngine){
    this.layoutIfNeeded(engine);
    const data=engine.display();
    for(const item of data){
      const e=this.entries.get(item.id)!;
      if(e.group.dataset.state!==item.state)e.group.dataset.state=item.state;
      const selected=String(item.id===this.selected);
      if(e.group.getAttribute('aria-pressed')!==selected)e.group.setAttribute('aria-pressed',selected);
      const text=item.job?item.state+' · #'+item.job:item.state;
      if(e.status.textContent!==text)e.status.textContent=text;
      e.bar.setAttribute('width',(128*item.progress).toFixed(1));
      if(item.mechanism==='spring'&&item.pose)e.part.setAttribute('transform',`translate(13 ${23+item.pose.angle*9}) scale(1.05)`);
      else e.part.setAttribute('transform','translate(13 23) scale(1.05)');
    }
    this.drawDetail(data.find(d=>d.id===this.selected));
    return data;
  }
  private drawDetail(item:Display|undefined){
    const show=item?.pose,marble=this.selected==='ramp',spring=this.selected==='spring';
    if(this.detail.dataset.id!==this.selected){
      this.detail.dataset.id=this.selected;
      const grid=el('path',{d:'M20 115H344M20 20v95m0 0v7m324-7v7M70 115v6m50-6v6m50-6v6m50-6v6m50-6v6',class:'datum'});
      const track=el('path',{d:marble?'M32 44 260 111':spring?'M30 90h290':'M34 65h290m-290 18h290',class:'detail-track'});
      const anchors=el('path',{d:marble?'M266 101v14':spring?'M35 58v45m289-45v45':'M34 57v40m290-40v40',class:'detail-anchor'});
      this.detail.replaceChildren(grid,track,anchors,...(marble?[this.lever,this.marker,this.wheel]:spring?[this.coil,this.wheel]:[this.wheel]));
      this.wheel.setAttribute('r',marble?'9':spring?'6':'10');
    }
    if(marble){
      const shift=(show?.travel??0)/rig.length,angle=(show?.angle??0)*180/Math.PI;
      this.wheel.setAttribute('cx',String(39+222*shift));
      this.wheel.setAttribute('cy',String(34+65*shift));
      this.lever.setAttribute('transform',`rotate(${-angle} 266 101)`);
    }else if(spring) {
      const travel=240+(show?.angle??0)*93;
      this.coil.setAttribute('d','M36 76 L55 76 '+Array.from({length:13},(_,i)=>`L${56+(travel-56)*i/13} ${i%2?88:63}`).join(' ')+` L${travel} 76`);
      this.wheel.setAttribute('cx',String(travel));this.wheel.setAttribute('cy','76');
    }else {
      this.wheel.setAttribute('cx',String(45+(item?.progress??0)*268));this.wheel.setAttribute('cy','64');
    }
  }
}
