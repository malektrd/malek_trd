// Private notes workspace
let notesCache=[];
async function loadNotes(){
 const {data:auth,error:authError}=await db.auth.getUser();
 if(authError||!auth.user)return;
 const {data,error}=await db.from("trading_notes").select("id,content,file_name,file_path,file_type,created_at").eq("user_id",auth.user.id).order("created_at",{ascending:false});
 if(error){$("notesMessages").textContent="تعذر تحميل الملاحظات: "+error.message;return;}
 notesCache=data||[];renderNotes();
}
function renderNotes(){
 const list=$("notesMessages");if(!list)return;
 $("notesCount").textContent=notesCache.length+" ملاحظة";list.replaceChildren();
 if(!notesCache.length){const empty=document.createElement("div");empty.className="empty";empty.textContent="لا توجد ملاحظات بعد. اكتب أول ملاحظة واحفظها هنا.";list.appendChild(empty);return;}
 notesCache.forEach(note=>{
  const card=document.createElement("article");card.className="note-card";
  const top=document.createElement("div");top.className="note-card-top";
  const date=document.createElement("time");date.className="note-date";date.textContent=new Date(note.created_at).toLocaleString("ar-SA",{dateStyle:"medium",timeStyle:"short"});
  const remove=document.createElement("button");remove.type="button";remove.className="note-delete";remove.textContent="حذف";remove.addEventListener("click",()=>deleteNote(note));top.append(date,remove);
  const content=document.createElement("div");content.className="note-content";content.textContent=note.content;card.append(top,content);
  if(note.file_path){const link=document.createElement("a");link.className="note-file-link";link.href="#";link.textContent="📎 "+(note.file_name||"ملف مرفق");link.addEventListener("click",async e=>{e.preventDefault();const {data,error}=await db.storage.from("trading-notes").createSignedUrl(note.file_path,60);if(error){alert("تعذر فتح الملف: "+error.message);return;}window.open(data.signedUrl,"_blank","noopener");});card.appendChild(link);}
  list.appendChild(card);
 });
}
$("noteFile").addEventListener("change",()=>{$("noteFileName").textContent=$("noteFile").files[0]?.name||"لا يوجد ملف مرفق";});
$("saveNoteBtn").addEventListener("click",async()=>{
 const content=$("noteInput").value.trim(),file=$("noteFile").files[0];
 if(!content&&!file){alert("اكتب ملاحظة أو اختر ملفاً لإرفاقه.");return;}
 const btn=$("saveNoteBtn");btn.disabled=true;btn.textContent="جارٍ الحفظ...";let uploadedPath=null;
 try{
  const {data:auth,error:authError}=await db.auth.getUser();if(authError||!auth.user)throw new Error("يرجى تسجيل الدخول مجدداً.");
  if(file){
   const allowedTypes=new Set(["image/jpeg","image/png","image/webp","application/pdf","text/plain","text/csv","application/vnd.ms-excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.ms-powerpoint","application/vnd.openxmlformats-officedocument.presentationml.presentation"]);
   const extension=file.name.split(".").pop().toLowerCase();
   const mimeByExtension={png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp",pdf:"application/pdf",txt:"text/plain",csv:"text/csv",xls:"application/vnd.ms-excel",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",ppt:"application/vnd.ms-powerpoint",pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation"};
   const contentType=allowedTypes.has(file.type)?file.type:mimeByExtension[extension];
   if(!contentType)throw new Error("نوع الملف غير مدعوم. استخدم صورة أو PDF أو TXT أو CSV أو ملف Office.");
   if(file.size>10*1024*1024)throw new Error("حجم الملف يتجاوز 10MB.");const safeName=file.name.replace(/[^\w.\-]/g,"_");uploadedPath=auth.user.id+"/"+Date.now()+"-"+safeName;const {error}=await db.storage.from("trading-notes").upload(uploadedPath,file,{upsert:false,contentType});if(error)throw error;}
  const {error}=await db.from("trading_notes").insert({user_id:auth.user.id,content:content||("ملف مرفق: "+file.name),file_name:file?.name||null,file_path:uploadedPath,file_type:file?.type||null});if(error)throw error;
  $("noteInput").value="";$("noteFile").value="";$("noteFileName").textContent="لا يوجد ملف مرفق";await loadNotes();
 }catch(error){if(uploadedPath)await db.storage.from("trading-notes").remove([uploadedPath]);alert("تعذر حفظ الملاحظة: "+(error?.message||"خطأ غير معروف"));}
 finally{btn.disabled=false;btn.textContent="حفظ الملاحظة";}
});
async function deleteNote(note){
 if(!confirm("هل تريد حذف هذه الملاحظة؟"))return;
 const {error}=await db.from("trading_notes").delete().eq("id",note.id);if(error){alert("تعذر حذف الملاحظة: "+error.message);return;}
 if(note.file_path)await db.storage.from("trading-notes").remove([note.file_path]);await loadNotes();
}
