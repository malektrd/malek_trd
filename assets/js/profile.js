"use strict";
async function loadPersonalProfile(){
 const set=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value??"—";};
 const {data:auth,error}=await db.auth.getUser();
 if(error||!auth?.user){set("profileDisplayName","تعذر تحميل الحساب");return;}
 const user=auth.user;
 let fullName=user.user_metadata?.full_name||user.user_metadata?.name||"";
 try{
  const {data:profile}=await db.from("profiles").select("full_name,created_at").eq("id",user.id).maybeSingle();
  if(profile?.full_name)fullName=profile.full_name;
  if(profile?.created_at)set("profileJoined",new Date(profile.created_at).toLocaleDateString("ar-SA",{year:"numeric",month:"long",day:"numeric"}));
 }catch(e){console.warn("Profile details unavailable",e);}
 if(!fullName)fullName=(user.email||"").split("@")[0]||"المتداول";
 set("profileDisplayName",fullName);set("profileFullName",fullName);set("profileEmail",user.email);set("profileEmailDetail",user.email);
 const avatar=(fullName.trim()[0]||user.email?.[0]||"M").toUpperCase();set("profileAvatar",avatar);
 if(!document.getElementById("profileJoined").textContent||document.getElementById("profileJoined").textContent==="—"){
  set("profileJoined",user.created_at?new Date(user.created_at).toLocaleDateString("ar-SA",{year:"numeric",month:"long",day:"numeric"}):"—");
 }
 const joined=user.created_at?new Date(user.created_at):null;
 set("profileMemberDays",joined?Math.max(1,Math.floor((Date.now()-joined.getTime())/86400000))+" يوم":"—");
 const [accountsResult,tradesResult]=await Promise.all([
  db.from("trading_accounts").select("id",{count:"exact",head:true}).eq("user_id",user.id),
  db.from("trades").select("id",{count:"exact",head:true}).eq("user_id",user.id)
 ]);
 set("profileAccountsCount",accountsResult.count??0);set("profileTradesCount",tradesResult.count??0);
 // No subscription table/provider is currently configured; never invent a plan or expiry.
 set("profilePlanName","لم يتم تحديد باقة");set("profilePlanStatus","بانتظار ربط نظام الاشتراكات");
 set("profileSubscriptionState","غير مربوط");set("profileSubscriptionExpiry","—");
}
