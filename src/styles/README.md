# Site background

The background is a gradient made in the
[jukeboxprint.com gradient maker](https://jukeboxprint.com/tools/gradient-maker), redrawn
live in the browser with WebGL so no image file is needed.

- `background.json` holds the gradient: the generator's own shader values for it.
- `meshBackground.ts` draws it. It is loaded once from `src/main.tsx` and does not need
  changing when you swap gradients.
- `body.css` has a plain CSS gradient that shows only if the browser has no WebGL2.

## Changing to a different gradient

1. Make the gradient in the generator's editor. Any mode, distortion, grain or colour
   setting is supported. Leave the page open; don't reload it, or the distortion pattern
   (its seed) may change.
2. Press **F12**, open the **Console**, paste the snippet below and press **Enter**. It
   prints `Ready`. (If Chrome blocks the paste, type `allow pasting`, press Enter and
   paste again.)
3. Drag any slider in the editor one step and back. The Console prints `Captured`.
4. Run `copy(__bg)` in the Console. This copies the settings.
5. Replace everything in `src/styles/background.json` with what you copied, and save.

The dev server picks up the change straight away.

```js
(()=>{const N=['uFullRes','uRegOff','uRegSize','uAspect','uMode','uCount','uPts','uCols','uStops','uDir','uLineLen','uCenter','uRadius','uPower','uEase','uBlobSize','uBlobEdge','uWarp','uWarpScale','uSeed','uGrainSeed','uGrain','uGrainPx','uSat','uBright','uContrast','uVignette','uDither','uSpace'],P=WebGL2RenderingContext.prototype,K=['uniform1f','uniform1i','uniform2f','uniform1fv','uniform2fv','uniform3fv'],O={},D=P.drawArrays;let cur=[];const undo=()=>{K.forEach(k=>P[k]=O[k]);P.drawArrays=D};K.forEach(k=>{O[k]=P[k];P[k]=function(l,...a){if(this.canvas.id==='gmCanvas')cur.push(a.length>1?a:a[0]&&a[0].length?Array.from(a[0]):a[0]);return O[k].call(this,l,...a)}});P.drawArrays=function(...a){if(this.canvas.id==='gmCanvas'){const v=cur;cur=[];if(v.length===N.length){undo();const o={};N.forEach((n,i)=>o[n]=v[i]);const c=o.uCount;o.uPts=o.uPts.slice(0,c*2);o.uCols=o.uCols.slice(0,c*3);o.uStops=o.uStops.slice(0,c);['uFullRes','uRegOff','uRegSize','uGrainPx'].forEach(n=>delete o[n]);window.__bg=JSON.stringify(o,null,2);console.log('Captured. Now run: copy(__bg)')}else console.warn('Unexpected capture ('+v.length+' values), nudge the slider again')}return D.apply(this,a)};console.log('Ready. Nudge a slider in the editor.')})();
```

### How the capture works

The generator draws its preview on a canvas with the id `gmCanvas`. The snippet briefly
wraps the browser's WebGL calls, records the 29 shader values the generator sends for one
redraw of that canvas, then removes itself. The values that depend on the preview's size
(resolution, crop and grain pixel size) are left out, because `meshBackground.ts`
works those out for the visitor's screen.

If the generator changes its code, the snippet may stop working; it then says
`Unexpected capture` rather than copying wrong values.
