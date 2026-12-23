/* MALEK TRD — enforce Latin digits in all visible UI text, regardless of Arabic language settings. */
(function(){
 const convert=value=>String(value).replace(/[\u0660-\u0669\u06f0-\u06f9]/g,ch=>String(ch.charCodeAt(0)<=0x0669?ch.charCodeAt(0)-0x0660:ch.charCodeAt(0)-0x06f0));
 const fixNode=node=>{
  if(node.nodeType===Node.TEXT_NODE){const next=convert(node.nodeValue);if(next!==node.nodeValue)node.nodeValue=next;return;}
  if(node.nodeType!==Node.ELEMENT_NODE)return;
  if(node.matches("input,textarea,select,option,button")) {
   ["placeholder","title","aria-label"].forEach(attr=>{const value=node.getAttribute(attr);if(value!==null){const next=convert(value);if(next!==value)node.setAttribute(attr,next)}});
   if((node.tagName==="INPUT"||node.tagName==="TEXTAREA")&&node.value){const next=convert(node.value);if(next!==node.value)node.value=next;}
  }
  node.childNodes.forEach(fixNode);
 };
 const run=()=>fixNode(document.body);
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",run,{once:true});else run();
 const observer=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(fixNode)));
 observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true});
 document.addEventListener("input",event=>{const el=event.target;if(el&&"value" in el){const next=convert(el.value);if(next!==el.value){const pos=el.selectionStart;el.value=next;if(typeof pos==="number"&&el.type!=="number"&&el.tagName!=="SELECT")try{el.setSelectionRange(pos,pos)}catch(_){}}}},true);
})();