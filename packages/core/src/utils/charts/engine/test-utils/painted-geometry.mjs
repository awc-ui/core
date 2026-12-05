export async function paintedGeometry(page, png, rays = []) {
  return page.evaluate(async ({png,rays})=>{
    const img=new Image();img.src=`data:image/png;base64,${png}`;await img.decode();
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
    const pixels=ctx.getImageData(0,0,c.width,c.height).data;
    const ink=(x,y,color)=>{x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=c.width||y>=c.height)return false;const i=(y*c.width+x)*4;return color.every((v,k)=>Math.abs(pixels[i+k]-v)<20);};
    const edges=rays.map(({cx,cy,angle,mid,span})=>{const hits=[];for(let r=mid-span;r<=mid+span;r+=.25)if(ink(cx+Math.cos(angle)*r,cy+Math.sin(angle)*r,[103,80,164]))hits.push(r);return{inner:hits[0],outer:hits.at(-1)};});
    const components=[[103,80,164],[224,64,128]].map(color=>{
      const visited=new Uint8Array(c.width*c.height),result=[];
      for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
        const index=y*c.width+x;if(visited[index]||!ink(x,y,color))continue;
        const pending=[index];visited[index]=1;let minX=x,maxX=x,minY=y,maxY=y,count=0;
        while(pending.length){const i=pending.pop(),xx=i%c.width,yy=Math.floor(i/c.width);count++;minX=Math.min(minX,xx);maxX=Math.max(maxX,xx);minY=Math.min(minY,yy);maxY=Math.max(maxY,yy);for(const [nx,ny]of [[xx-1,yy],[xx+1,yy],[xx,yy-1],[xx,yy+1]])if(nx>=0&&ny>=0&&nx<c.width&&ny<c.height){const ni=ny*c.width+nx;if(!visited[ni]&&ink(nx,ny,color)){visited[ni]=1;pending.push(ni);}}}
        if(count>2)result.push({minX,maxX,minY,maxY});
      }return result;
    });
    return{edges,components};
  },{png,rays});
}
