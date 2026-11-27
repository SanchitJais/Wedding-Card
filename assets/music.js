/* =========================================================
   Background music — shared by the invitation and the event pages.

   • Tries to start playing as soon as the page opens.
   • Browsers block sound until the visitor interacts with the page, so if
     that happens it starts on the very first tap / click / key press and
     shows a small "Tap for music" hint until then.
   • A round button (bottom-right) mutes / unmutes. The choice is remembered.
   • The playback position is carried across pages, so opening an event page
     continues the track instead of restarting it.
   • Pauses while the tab is hidden and fades in gently.
   ========================================================= */
(function () {
  "use strict";

  var VOLUME = 0.55; // 0 – 1
  var FADE_IN_MS = 2200;
  var KEY_OFF = "wedding-music-off"; // localStorage: "1" when the visitor muted it
  var KEY_TIME = "wedding-music-time"; // sessionStorage: playback position (seconds)

  var script =
    document.currentScript || document.querySelector('script[src*="music.js"]');
  if (!script) return;
  var SRC = new URL("audio/background-music.m4a", script.src).href;

  function read(store, key) {
    try {
      return window[store].getItem(key);
    } catch (e) {
      return null;
    }
  }
  function write(store, key, val) {
    try {
      window[store].setItem(key, val);
    } catch (e) {}
  }

  /* ---------- audio ---------- */
  var audio = new Audio();
  audio.src = SRC;
  audio.loop = true;
  audio.preload = "auto";
  audio.volume = 0;
  audio.setAttribute("playsinline", "");

  var savedTime = parseFloat(read("sessionStorage", KEY_TIME));
  if (savedTime > 0) {
    audio.addEventListener(
      "loadedmetadata",
      function () {
        try {
          if (audio.duration) audio.currentTime = savedTime % audio.duration;
        } catch (e) {}
      },
      { once: true },
    );
  }

  var userOff = read("localStorage", KEY_OFF) === "1";
  var hiddenPause = false;
  var fadeRaf = 0;

  /* Small public API so a page (the invitation's loading screen) can find out
     whether the browser allowed autoplay, and start the music from a tap.
     state: "pending" | "playing" | "blocked" (needs a tap) | "off" (visitor
     muted it) | "error" (file can't play) */
  var api = (window.weddingMusic = {
    state: userOff ? "off" : "pending",
    _waiting: [],
    whenKnown: function (cb) {
      if (api.state !== "pending") cb(api.state);
      else api._waiting.push(cb);
    },
    start: function () {
      userOff = false;
      write("localStorage", KEY_OFF, "0");
      tryPlay();
    },
  });
  function setState(s) {
    api.state = s;
    api._waiting.splice(0).forEach(function (cb) {
      cb(s);
    });
  }

  function fadeTo(target, ms) {
    cancelAnimationFrame(fadeRaf);
    var from = audio.volume;
    var t0 = performance.now();
    (function step(now) {
      var k = Math.min(1, (now - t0) / ms);
      try {
        audio.volume = from + (target - from) * k;
      } catch (e) {}
      if (k < 1) fadeRaf = requestAnimationFrame(step);
    })(t0);
  }

  /* ---------- button ---------- */
  var css = document.createElement("style");
  css.textContent =
    ".music-btn{position:fixed;right:16px;bottom:16px;z-index:10000;width:46px;height:46px;border-radius:50%;" +
    "border:1px solid rgba(190,151,47,.6);background:rgba(252,245,238,.94);color:#946C1C;cursor:pointer;" +
    "display:flex;align-items:center;justify-content:center;padding:0;" +
    "box-shadow:0 10px 24px -8px rgba(83,27,44,.5);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);" +
    "transition:transform .25s ease,background .25s ease;-webkit-tap-highlight-color:transparent;}" +
    ".music-btn:hover{transform:scale(1.07);background:#fff;}" +
    "body.loading .music-btn,body.loading .music-hint{opacity:0;pointer-events:none;}" +
    ".music-btn:focus-visible{outline:2px solid #946C1C;outline-offset:3px;}" +
    ".music-btn svg{width:20px;height:20px;display:block;}" +
    ".music-btn .eq{display:none;align-items:flex-end;gap:2.5px;height:16px;}" +
    ".music-btn .eq i{display:block;width:2.5px;height:100%;border-radius:2px;background:#7A2A41;" +
    "transform-origin:50% 100%;animation:musicEq 1s ease-in-out infinite;}" +
    ".music-btn .eq i:nth-child(2){animation-delay:-.45s;animation-duration:.85s;}" +
    ".music-btn .eq i:nth-child(3){animation-delay:-.2s;animation-duration:1.15s;}" +
    ".music-btn .eq i:nth-child(4){animation-delay:-.7s;animation-duration:.95s;}" +
    ".music-btn.playing .eq{display:flex;}" +
    ".music-btn.playing svg{display:none;}" +
    ".music-btn.blocked::after{content:'';position:absolute;inset:-5px;border-radius:50%;" +
    "border:1.5px solid rgba(190,151,47,.7);animation:musicPulse 1.8s ease-out infinite;}" +
    ".music-hint{position:fixed;right:70px;bottom:26px;z-index:10000;padding:7px 14px;border-radius:100px;" +
    "background:rgba(252,245,238,.96);border:1px solid rgba(190,151,47,.45);color:#7A2A41;" +
    "font:600 .6rem/1 'Manrope',system-ui,sans-serif;letter-spacing:.2em;text-transform:uppercase;white-space:nowrap;" +
    "box-shadow:0 10px 24px -10px rgba(83,27,44,.45);opacity:0;transform:translateX(6px);pointer-events:none;" +
    "transition:opacity .5s ease,transform .5s ease;}" +
    ".music-hint.show{opacity:1;transform:none;}" +
    "@keyframes musicEq{0%,100%{transform:scaleY(.25)}50%{transform:scaleY(1)}}" +
    "@keyframes musicPulse{0%{transform:scale(.9);opacity:.9}100%{transform:scale(1.5);opacity:0}}" +
    "@media (prefers-reduced-motion:reduce){.music-btn .eq i{animation:none;transform:scaleY(.6)}.music-btn.blocked::after{animation:none;opacity:.6}}" +
    "@media (max-width:640px){.music-btn{right:12px;bottom:12px;width:42px;height:42px}.music-hint{right:62px;bottom:21px}}";
  document.head.appendChild(css);

  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "music-btn";
  btn.innerHTML =
    '<span class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';

  var hint = document.createElement("div");
  hint.className = "music-hint";
  hint.textContent = "Tap for music ♪";

  function render() {
    var playing = !audio.paused;
    btn.classList.toggle("playing", playing);
    btn.setAttribute("aria-pressed", String(playing));
    btn.setAttribute(
      "aria-label",
      playing ? "Mute background music" : "Play background music",
    );
    btn.title = playing ? "Mute music" : "Play music";
  }

  /* ---------- starting / blocked-autoplay handling ---------- */
  var gestureEvents = [
    "pointerdown",
    "pointerup",
    "mousedown",
    "touchend",
    "keydown",
    "click",
  ];
  var hintTimer = 0;

  function armGestureStart() {
    gestureEvents.forEach(function (ev) {
      document.addEventListener(ev, onGesture, { capture: true, passive: true });
    });
    btn.classList.add("blocked");
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () {
      // the invitation's loading screen has its own "Tap to enter" prompt
      var loading = document.body.classList.contains("loading");
      if (!userOff && audio.paused && !loading) hint.classList.add("show");
    }, 1200);
  }
  function disarmGestureStart() {
    gestureEvents.forEach(function (ev) {
      document.removeEventListener(ev, onGesture, { capture: true });
    });
    btn.classList.remove("blocked");
    clearTimeout(hintTimer);
    hint.classList.remove("show");
  }
  function onGesture(e) {
    if (btn.contains(e.target)) return; // the button handles its own click
    if (userOff) return;
    tryPlay();
  }

  function tryPlay() {
    var p;
    try {
      p = audio.play();
    } catch (e) {
      armGestureStart();
      setState("blocked");
      return;
    }
    if (p && typeof p.then === "function") {
      p.then(
        function () {
          disarmGestureStart();
          fadeTo(VOLUME, FADE_IN_MS);
          render();
          setState("playing");
        },
        function (err) {
          if (err && err.name && err.name !== "NotAllowedError") {
            // not an autoplay block (e.g. the file can't be decoded) — don't nag
            render();
            setState("error");
            return;
          }
          // autoplay blocked — wait for the first tap / click / key press
          armGestureStart();
          render();
          setState("blocked");
        },
      );
    } else {
      disarmGestureStart();
      fadeTo(VOLUME, FADE_IN_MS);
      render();
      setState("playing");
    }
  }

  btn.addEventListener("click", function () {
    if (!audio.paused) {
      userOff = true;
      write("localStorage", KEY_OFF, "1");
      audio.pause();
      render();
    } else {
      userOff = false;
      write("localStorage", KEY_OFF, "0");
      disarmGestureStart();
      audio.volume = 0;
      tryPlay();
    }
  });

  /* ---------- housekeeping ---------- */
  audio.addEventListener("pause", render);
  audio.addEventListener("play", render);

  var lastSave = 0;
  audio.addEventListener("timeupdate", function () {
    var now = Date.now();
    if (now - lastSave > 1000) {
      lastSave = now;
      write("sessionStorage", KEY_TIME, String(audio.currentTime));
    }
  });
  window.addEventListener("pagehide", function () {
    write("sessionStorage", KEY_TIME, String(audio.currentTime));
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (!audio.paused) {
        hiddenPause = true;
        audio.pause();
      }
    } else if (hiddenPause) {
      hiddenPause = false;
      if (!userOff) tryPlay();
    }
  });

  function init() {
    document.body.appendChild(btn);
    document.body.appendChild(hint);
    render();
    if (!userOff) tryPlay();
    // never leave a page waiting on us
    setTimeout(function () {
      if (api.state === "pending") setState("error");
    }, 3000);
  }
  if (document.body) init();
  else document.addEventListener("DOMContentLoaded", init);
})();
