// MALEK TRD — authenticated account center
let profileCenterUser = null;
let profileCenterLoaded = false;

function profileStatus(id, message, success = true) {
  const node = document.getElementById(id);
  if (!node) return;
  node.textContent = message;
  node.style.color = success ? "#5ce0b5" : "#e9a5ad";
}

function profileLanguage() {
  return document.documentElement.lang === "en" ? "en" : "ar";
}

function applyProfileLanguage(language = profileLanguage()) {
  document.querySelectorAll("#page-profile [data-ar][data-en]").forEach(node => {
    node.textContent = node.dataset[language] || node.dataset.ar;
  });
  const isEnglish = language === "en";
  const fullName = document.getElementById("profileFullName");
  const newPassword = document.getElementById("profileNewPassword");
  const confirmPassword = document.getElementById("profileConfirmPassword");
  if (fullName) fullName.placeholder = isEnglish ? "Enter your name" : "اكتب اسمك";
  if (newPassword) newPassword.placeholder = isEnglish ? "At least 8 characters" : "8 أحرف على الأقل";
  if (confirmPassword) confirmPassword.placeholder = isEnglish ? "Re-enter your password" : "أعد كتابة كلمة المرور";
  const menuButton = document.getElementById("profileManageBtn");
  if (menuButton) menuButton.querySelector("span:last-child").textContent = isEnglish ? "Manage account" : "إدارة الحساب";
  document.getElementById("page-profile")?.setAttribute("dir", isEnglish ? "ltr" : "rtl");
}

async function loadProfileCenter() {
  const { data: authData, error: authError } = await db.auth.getUser();
  if (authError || !authData?.user) {
    profileStatus("profileDetailsStatus", "يرجى تسجيل الدخول مجدداً.", false);
    return;
  }

  profileCenterUser = authData.user;
  const { data, error } = await db.from("profiles")
    .select("full_name, preferences, created_at")
    .eq("id", profileCenterUser.id)
    .maybeSingle();

  if (error) {
    profileStatus("profileDetailsStatus", "تعذر تحميل بيانات الحساب: " + error.message, false);
    return;
  }

  const preferences = data?.preferences && typeof data.preferences === "object" ? data.preferences : {};
  const displayName = data?.full_name || profileCenterUser.user_metadata?.full_name || "المتداول";
  document.getElementById("profileDisplayName").textContent = displayName;
  document.getElementById("profileDisplayEmail").textContent = profileCenterUser.email || "—";
  document.getElementById("profileFullName").value = data?.full_name || profileCenterUser.user_metadata?.full_name || "";
  document.getElementById("profileEmailInput").value = profileCenterUser.email || "";
  document.getElementById("profileLanguage").value = preferences.language || profileLanguage();
  document.getElementById("profileCurrency").value = preferences.currency || "USD";
  document.getElementById("profileTimezone").value = preferences.timezone || "Asia/Riyadh";

  const createdAt = data?.created_at || profileCenterUser.created_at;
  if (createdAt) {
    const locale = profileLanguage() === "en" ? "en-US" : "ar-SA-u-nu-latn";
    document.getElementById("profileMemberSince").textContent =
      (locale === "en-US" ? "Member since " : "عضو منذ ") +
      new Date(createdAt).toLocaleDateString(locale, { year: "numeric", month: "long" });
  }

  applyProfileLanguage();
  profileCenterLoaded = true;
}

document.getElementById("profileManageBtn")?.addEventListener("click", () => {
  const menu = document.getElementById("profileMenu");
  if (menu) menu.hidden = true;
  document.getElementById("profileToggle")?.setAttribute("aria-expanded", "false");
  goPage("profile");
  window.scrollTo({ top: 0, behavior: "smooth" });
});

document.getElementById("profileDetailsForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  const fullName = document.getElementById("profileFullName").value.trim();
  const requestedEmail = document.getElementById("profileEmailInput").value.trim();
  if (fullName.length > 80) return profileStatus("profileDetailsStatus", "الاسم أطول من الحد المسموح.", false);
  if (!requestedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requestedEmail)) {
    return profileStatus("profileDetailsStatus", "أدخل بريداً إلكترونياً صحيحاً.", false);
  }

  button.disabled = true;
  profileStatus("profileDetailsStatus", "جارٍ حفظ البيانات...");
  try {
    const currentEmail = (profileCenterUser?.email || "").toLowerCase();
    let emailNotice = "";
    if (requestedEmail.toLowerCase() !== currentEmail) {
      const { error: emailError } = await db.auth.updateUser({ email: requestedEmail });
      if (emailError) throw emailError;
      emailNotice = profileLanguage() === "en"
        ? " A confirmation message was sent to the new email."
        : " أُرسل رابط تأكيد إلى البريد الجديد.";
    }

    const { data: authData, error: authError } = await db.auth.getUser();
    if (authError || !authData?.user) throw authError || new Error("انتهت جلسة الدخول.");
    const { error } = await db.from("profiles").upsert({
      id: authData.user.id,
      full_name: fullName || null,
      preferences: {
        language: document.getElementById("profileLanguage").value,
        currency: document.getElementById("profileCurrency").value,
        timezone: document.getElementById("profileTimezone").value
      }
    }, { onConflict: "id" });
    if (error) throw error;
    document.getElementById("profileDisplayName").textContent = fullName || "المتداول";
    profileStatus("profileDetailsStatus",
      (profileLanguage() === "en" ? "Profile details saved." : "تم حفظ بيانات الحساب.") + emailNotice);
  } catch (error) {
    profileStatus("profileDetailsStatus", error?.message || "تعذر حفظ البيانات.", false);
  } finally {
    button.disabled = false;
  }
});

document.getElementById("profilePreferencesForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const { data: authData, error: authError } = await db.auth.getUser();
    if (authError || !authData?.user) throw authError || new Error("انتهت جلسة الدخول.");
    const { data: existing, error: readError } = await db.from("profiles")
      .select("full_name, preferences").eq("id", authData.user.id).maybeSingle();
    if (readError) throw readError;
    const preferences = {
      ...(existing?.preferences || {}),
      language: document.getElementById("profileLanguage").value,
      currency: document.getElementById("profileCurrency").value,
      timezone: document.getElementById("profileTimezone").value
    };
    const { error } = await db.from("profiles").upsert({
      id: authData.user.id,
      full_name: existing?.full_name || document.getElementById("profileFullName").value.trim() || null,
      preferences
    }, { onConflict: "id" });
    if (error) throw error;
    currentLanguage = preferences.language;
    translate();
    applyProfileLanguage(preferences.language);
    profileStatus("profilePrefsStatus", preferences.language === "en" ? "Preferences saved." : "تم حفظ التفضيلات.");
  } catch (error) {
    profileStatus("profilePrefsStatus", error?.message || "تعذر حفظ التفضيلات.", false);
  } finally {
    button.disabled = false;
  }
});

document.getElementById("profilePasswordForm")?.addEventListener("submit", async event => {
  event.preventDefault();
  const password = document.getElementById("profileNewPassword").value;
  const confirmation = document.getElementById("profileConfirmPassword").value;
  if (password.length < 8) return profileStatus("profilePasswordStatus", "كلمة المرور يجب ألا تقل عن 8 أحرف.", false);
  if (password !== confirmation) return profileStatus("profilePasswordStatus", "كلمتا المرور غير متطابقتين.", false);
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const { error } = await db.auth.updateUser({ password });
    if (error) throw error;
    event.currentTarget.reset();
    profileStatus("profilePasswordStatus", profileLanguage() === "en" ? "Password updated successfully." : "تم تحديث كلمة المرور بنجاح.");
  } catch (error) {
    profileStatus("profilePasswordStatus", error?.message || "تعذر تحديث كلمة المرور.", false);
  } finally {
    button.disabled = false;
  }
});

document.getElementById("deleteAccountBtn")?.addEventListener("click", async () => {
  const english = profileLanguage() === "en";
  const phrase = window.prompt(english
    ? 'This permanently deletes your account and its trading data. Type DELETE to continue.'
    : 'سيؤدي هذا إلى حذف حسابك وبيانات التداول نهائياً. اكتب DELETE للمتابعة.');
  if (phrase !== "DELETE") {
    if (phrase !== null) profileStatus("deleteAccountStatus", english ? "Confirmation did not match." : "عبارة التأكيد غير مطابقة.", false);
    return;
  }
  const finalCheck = window.confirm(english
    ? "Final confirmation: delete your MALEK TRD account permanently?"
    : "تأكيد أخير: هل تريد حذف حساب MALEK TRD نهائياً؟");
  if (!finalCheck) return;

  const button = document.getElementById("deleteAccountBtn");
  button.disabled = true;
  profileStatus("deleteAccountStatus", english ? "Deleting account securely..." : "جارٍ حذف الحساب بأمان...");
  try {
    const { data, error } = await db.functions.invoke("delete-account", {
      body: { confirmation: "DELETE" }
    });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || "تعذر حذف الحساب.");
    await db.auth.signOut({ scope: "local" }).catch(() => {});
    document.getElementById("dashboard").style.display = "none";
    document.getElementById("publicHeader").style.display = "flex";
    showLanding();
    window.alert(english ? "Your account and associated data have been deleted." : "تم حذف حسابك والبيانات المرتبطة به.");
  } catch (error) {
    profileStatus("deleteAccountStatus", error?.message || "تعذر حذف الحساب. حاول مجدداً.", false);
    button.disabled = false;
  }
});

document.addEventListener("app-language-change", event => {
  applyProfileLanguage(event.detail?.language || profileLanguage());
});
