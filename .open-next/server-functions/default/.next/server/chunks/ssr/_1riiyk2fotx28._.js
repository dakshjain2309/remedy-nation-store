(()=>{"use strict";module.exports=[90790,a=>{var b=a.i(87924),c=a.i(72131),d=a.i(9923);a.s(["default",0,function({product:a}){let[e,f]=(0,c.useState)(!1),g=(0,d.f)(a=>a.addItem),h=a.stock_quantity<1;return h?(0,b.jsx)("span",{className:"text-sm text-gray-400",children:"Sold out"}):(0,b.jsx)("button",{onClick:b=>{b.preventDefault(),b.stopPropagation(),h||(g(a),f(!0),setTimeout(()=>f(!1),1500))},className:`
        px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200
        ${e?"bg-green-500 text-white scale-95":"bg-black text-white hover:bg-gray-800 active:scale-95"}
      `,children:e?"Added!":"Add"})}])},96659,a=>{a.s(["i",0,function(a,b="INR",c="en-IN"){return new Intl.NumberFormat(c,{style:"currency",currency:b}).format(a)},"A",0,function(a){return a.toLowerCase().trim().replace(/[^\w\s-]/g,"").replace(/[\s_-]+/g,"-").replace(/^-+|-+$/g,"")}])}]})();

//# sourceMappingURL=_1riiyk2fotx28._.js.map