"use strict";
let profileCurrentUser=null;
let profileSelectedAvatar=null;
function profileSet(id,value){const el=document.getElementById(id);if(el)el.textContent=value??"—";}
function profileRenderAvatar(value,fallback="M"){
 const targets=[document.getElementById("profileAvatar"),document.getElementById("dashboardProfileAvatar")].filter(Boolean);
 targets.forEach(el=>{
  el.replaceChildren();
  if(value&&typeof value==="string"&&value.startsWith("data:image/")){
   const img=document.createElement("img");img.src=value;img.alt="Profile photo";el.appendChild(img);
  }else{el.textContent=(fallback||"M").trim().charAt(0).toUpperCase()||"M";}
 });
}
async function loadPersonalProfile(){
 const {data:auth,error}=await db.auth.getUser();
 if(error||!auth?.user){profileSet("profileDisplayName","تعذر تحميل الحساب");return;}
 const user=auth.user;profileCurrentUser=user;
 let fullName=user.user_metadata?.full_name||user.user_metadata?.name||"";
 try{
  const {data:profile}=await db.from("profiles").select("full_name,created_at").eq("id",user.id).maybeSingle();
  if(profile?.full_name)fullName=profile.full_name;
  if(profile?.created_at)profileSet("profileJoined",new Date(profile.created_at).toLocaleDateString("ar-SA",{year:"numeric",month:"long",day:"numeric"}));
 }catch(e){console.warn("Profile details unavailable",e);}
 if(!fullName)fullName=(user.email||"").split("@")[0]||"المتداول";
 profileSet("profileDisplayName",fullName);profileSet("profileFullName",fullName);
 profileSet("profileEmail",user.email);profileSet("profileEmailDetail",user.email);
 profileRenderAvatar(user.user_metadata?.avatar_url,fullName);
 const nameInput=document.getElementById("editProfileName"),emailInput=document.getElementById("editProfileEmail");
 if(nameInput)nameInput.value=fullName;if(emailInput)emailInput.value=user.email||"";
 const joined=user.created_at?new Date(user.created_at):null;
 if(!document.getElementById("profileJoined").textContent||document.getElementById("profileJoined").textContent==="—")profileSet("profileJoined",joined?joined.toLocaleDateString("ar-SA",{year:"numeric",month:"long",day:"numeric"}):"—");
 profileSet("profileMemberDays",joined?Math.max(1,Math.floor((Date.now()-joined.getTime())/86400000))+" يوم":"—");
 const [accountsResult]=await Promise.all([db.from("trading_accounts").select("id",{count:"exact",head:true}).eq("user_id",user.id)]);
 profileSet("profileAccountsCount",accountsResult.count??0);
 // Trades are associated through trading accounts; the trade total is derived from the already-loaded account-scoped list.
 profileSet("profileTradesCount",typeof trades!=="undefined"&&Array.isArray(trades)?trades.length:0);
 profileSet("profilePlanName","لم يتم تحديد باقة");profileSet("profilePlanStatus","بانتظار ربط نظام الاشتراكات");
 profileSet("profileSubscriptionState","غير مربوط");profileSet("profileSubscriptionExpiry","—");
}
function profileCompressImage(file){
 return new Promise((resolve,reject)=>{
  if(!file||!/^image\/(png|jpeg|webp)$/.test(file.type)){reject(new Error("اختر صورة PNG أو JPG أو WebP."));return;}
  if(file.size>5*1024*1024){reject(new Error("حجم الصورة يجب ألا يتجاوز 5 ميغابايت."));return;}
  const reader=new FileReader();
  reader.onerror=()=>reject(new Error("تعذرت قراءة الصورة."));
  reader.onload=()=>{
   const img=new Image();img.onerror=()=>reject(new Error("ملف الصورة غير صالح."));
   img.onload=()=>{
    const scale=Math.min(1,320/Math.max(img.width,img.height)),canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
    canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
    const data=canvas.toDataURL("image/jpeg",.68);
    if(data.length>180000){reject(new Error("الصورة الناتجة كبيرة؛ جرّب صورة أبسط."));return;}resolve(data);
   };img.src=reader.result;
  };reader.readAsDataURL(file);
 });
}
document.addEventListener("DOMContentLoaded",()=>{
 const editor=document.getElementById("profileEditor"),form=document.getElementById("profileEditForm");
 const status=document.getElementById("profileEditStatus"),photo=document.getElementById("profilePhotoInput");
 document.getElementById("openProfileEditor")?.addEventListener("click",()=>{if(editor)editor.hidden=false;});
 document.getElementById("closeProfileEditor")?.addEventListener("click",()=>{if(editor)editor.hidden=true;});
 photo?.addEventListener("change",async()=>{
  const file=photo.files?.[0];if(!file)return;
  try{profileSelectedAvatar=await profileCompressImage(file);profileRenderAvatar(profileSelectedAvatar,document.getElementById("editProfileName").value);}
  catch(e){profileSelectedAvatar=null;if(status)status.textContent=e.message;}
 });
 form?.addEventListener("submit",async event=>{
  event.preventDefault();if(!profileCurrentUser)return;
  const button=document.getElementById("saveProfileBtn"),name=document.getElementById("editProfileName").value.trim(),email=document.getElementById("editProfileEmail").value.trim();
  if(!name){status.textContent="يرجى إدخال الاسم.";return;}
  button.disabled=true;status.textContent="جارٍ حفظ التعديلات...";
  try{
   const metadata={...(profileCurrentUser.user_metadata||{}),full_name:name};
   if(profileSelectedAvatar)metadata.avatar_url=profileSelectedAvatar;
   const {error:authError}=await db.auth.updateUser({data:metadata});
   if(authError)throw authError;
   const {error:profileError}=await db.from("profiles").update({full_name:name}).eq("id",profileCurrentUser.id);
   if(profileError)throw profileError;
   let emailMessage="";
   if(email&&email!==profileCurrentUser.email){
    const {error:emailError}=await db.auth.updateUser({email});
    if(emailError)throw emailError;
    emailMessage=" أرسلنا رسالة لتأكيد البريد الجديد؛ سيبقى البريد الحالي فعالاً حتى التأكيد.";
   }
   profileSelectedAvatar=null;await loadPersonalProfile();
   status.textContent="تم حفظ بياناتك بنجاح."+emailMessage;
  }catch(error){status.textContent="تعذر الحفظ: "+(error?.message||"خطأ غير متوقع");}
  finally{button.disabled=false;}
 });
});
