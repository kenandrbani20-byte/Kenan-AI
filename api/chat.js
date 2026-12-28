<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>مساعد كنان الذكي</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; background: #0f172a; color: #f8fafc; display: flex; flex-direction: column; height: 100vh; }
    header { padding: 14px 18px; background: #111827; border-bottom: 1px solid #1f2937; display: flex; justify-content: space-between; align-items: center; gap: 10px; }
    .title { font-weight: 700; font-size: 16px; }
    .badge { font-size: 12px; background: #1d4ed8; color: #fff; padding: 4px 10px; border-radius: 999px; white-space: nowrap; }
    main { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
    .msg { max-width: 85%; padding: 12px 14px; border-radius: 14px; line-height: 1.6; white-space: pre-wrap; }
    .user { align-self: flex-start; background: #2563eb; color: #fff; }
    .bot { align-self: flex-end; background: #1e293b; color: #f8fafc; border: 1px solid #334155; }
    footer { padding: 12px; background: #111827; border-top: 1px solid #1f2937; }
    .form { display: flex; gap: 8px; }
    input { flex: 1; padding: 12px; border-radius: 10px; border: 1px solid #334155; background: #0f172a; color: #fff; font-size: 15px; }
    button { padding: 12px 18px; border-radius: 10px; border: 0; background: #22c55e; color: #052e16; font-weight: 700; cursor: pointer; }
    button:disabled { opacity: 0.6; }
    .credit { text-align: center; font-size: 12px; color: #94a3b8; margin-top: 8px; }
  </style>
</head>
<body>
  <header>
    <div class="title">مساعد كنان الذكي</div>
    <div class="badge">مطور من كنان</div>
  </header>

  <main id="chat">
    <div class="msg bot">أهلاً بك! اسألني أي سؤال عام أو عن دراستك أو أفكارك.</div>
  </main>

  <footer>
    <form class="form" id="form">
      <input id="input" type="text" placeholder="اكتب سؤالك هنا..." required />
      <button id="send" type="submit">إرسال</button>
    </form>
    <div class="credit">مطور من كنان</div>
  </footer>

  <script>
    const chat = document.getElementById("chat");
    const form = document.getElementById("form");
    const input = document.getElementById("input");
    const send = document.getElementById("send");
    const history = [];

    function addMsg(text, role) {
      const div = document.createElement("div");
      div.className = `msg ${role === "user" ? "user" : "bot"}`;
      div.textContent = text;
      chat.appendChild(div);
      chat.scrollTop = chat.scrollHeight;
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;

      addMsg(text, "user");
      input.value = "";
      send.disabled = true;

      const loading = document.createElement("div");
      loading.className = "msg bot";
      loading.textContent = "جاري التفكير...";
      chat.appendChild(loading);
      chat.scrollTop = chat.scrollHeight;

      try {
        const res = await fetch(AQ.Ab8RN6IhTpr5xSUQGwoz5ucL4JUVhUkbdml7zBziUWbd_Ok7-Q
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, history }),
        });
        const text = await res.text();
const data = JSON.parse(text);
        loading.remove();
        if (!res.ok) throw new Error(data.error || "حدث خطأ");
        addMsg(data.reply, "assistant");
        history.push({ role: "user", content: text }, { role: "assistant", content: data.reply });
      } catch (err) {
        loading.remove();
        addMsg("تعذر الحصول على رد حالياً: " + err.message, "assistant");
      } finally {
        send.disabled = false;
        input.focus();
      }
    });
  </script>
</body>
</html>
