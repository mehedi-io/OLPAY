// Re-plays the hero "incoming payment -> verified" animation on a loop
// so the demo panel always feels alive, without adding motion anywhere else.
(function () {
  const bubble = document.getElementById("smsBubble");
  const card = document.getElementById("verifyCard");
  const trxDot = document.getElementById("trxDot");
  const trxCheck = document.getElementById("trxCheck");
  const result = document.getElementById("verifyResult");
  if (!bubble || !card) return;

  const CYCLE_MS = 6000;

  function play() {
    [bubble, card, result].forEach((el) => {
      el.style.animation = "none";
      // force reflow so the animation can restart
      void el.offsetWidth;
    });
    trxDot.classList.add("dot-pending");
    trxCheck.textContent = "…";

    bubble.style.animation = "rise .5s ease forwards";
    bubble.style.animationDelay = ".2s";
    card.style.animation = "rise .5s ease forwards";
    card.style.animationDelay = ".9s";
    result.style.animation = "rise .5s ease forwards";
    result.style.animationDelay = "2s";

    setTimeout(() => {
      trxDot.classList.remove("dot-pending");
      trxCheck.textContent = "মিলেছে";
    }, 1900);
  }

  play();
  setInterval(play, CYCLE_MS);
})();

// ---- Mobile nav ----
(function () {
  const hamburger = document.getElementById("navHamburger");
  const closeBtn = document.getElementById("closeNav");
  const backdrop = document.getElementById("mobileNavBackdrop");
  const panel = document.getElementById("mobileNavPanel");
  if (!hamburger) return;

  function openNav() { document.body.classList.add("mobile-nav-open"); }
  function closeNav() { document.body.classList.remove("mobile-nav-open"); }

  hamburger.addEventListener("click", openNav);
  closeBtn.addEventListener("click", closeNav);
  backdrop.addEventListener("click", closeNav);
  panel.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeNav));
})();
