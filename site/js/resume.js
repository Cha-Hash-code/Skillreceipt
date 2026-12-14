(function () {
  const btn = document.getElementById("copy-linkedin");
  const block = document.getElementById("linkedin-copy");
  const note = document.getElementById("copy-note");
  if (!btn || !block) return;
  btn.addEventListener("click", async () => {
    const text = block.innerText.trim();
    try {
      await navigator.clipboard.writeText(text);
      if (note) note.textContent = "Copied to your clipboard. Paste it into LinkedIn yourself. SkillReceipt does not log into LinkedIn or post for you.";
    } catch (err) {
      if (note) note.textContent = "Clipboard access was blocked in this browser. Select the sample text and copy it manually.";
    }
  });
})();
