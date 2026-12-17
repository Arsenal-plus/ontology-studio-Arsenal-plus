const $ = (s) => document.querySelector(s),
  form = $("form"),
  fields = form.elements;
async function post(path, body) {
  const res = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Studio": "1" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
function change(u) {
  if (!u.temporary) return;
  $("h1").textContent = "Создайте пароль";
  $("#info").textContent =
    "Смените временный пароль, чтобы получить доступ к редактору.";
  $("#new").hidden = false;
  $("#back").hidden = false;
  fields.login.value = u.login;
  fields.login.readOnly = true;
  fields.password.disabled = false;
  $("#current").textContent = "Временный пароль";
  $("button").textContent = "Сохранить пароль";
  fields.password.focus();
}
$("#back").onclick = async () => {
  await post("logout", {});
  location.reload();
};
form.onsubmit = async (e) => {
  e.preventDefault();
  $("[role=alert]").textContent = "";
  $("button").disabled = true;
  try {
    if (fields.password.disabled) {
      const u = await post("login", {
        login: fields.login.value,
        password: fields.current.value,
      });
      if (u.temporary) {
        change(u);
        return;
      }
    } else
      await post("password", {
        current: fields.current.value,
        password: fields.password.value,
      });
    location.replace("/");
  } catch (err) {
    $("[role=alert]").textContent = err.message;
  } finally {
    $("button").disabled = false;
  }
};
fetch("/api/me")
  .then((r) => (r.ok ? r.json() : {}))
  .then(change)
  .finally(() => ($("button").disabled = false));
