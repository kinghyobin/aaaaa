// 각도 어림 맞히기 프로그램 (Angle Guesser)
// JavaScript Engine

(function() {
  'use strict';

  // --- State Management ---
  const state = {
    maxRange: 180,              // 180 or 360
    orientationMode: 'fixed',    // 'fixed' or 'random'
    gameMode: 'infinite',       // 'infinite' or 'challenge10'
    soundEnabled: true,
    
    currentRound: 1,
    actualAngle: 45,
    baseAngle: 0,               // degrees (0 = right)
    userAngle: null,
    isAnswered: false,

    // Statistics
    stats: {
      count: 0,
      totalDiff: 0,
      bestDiff: null,
      currentStreak: 0,
      maxStreak: 0,
      history: []
    },

    // Challenge 10 state
    challenge: {
      round: 1,
      totalScore: 0,
      totalDiff: 0
    }
  };

  // --- Audio Synthesizer (Web Audio API) ---
  let audioCtx = null;

  function initAudio() {
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        audioCtx = new AudioContext();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  function playTone(freq, type = 'sine', duration = 0.15, startTime = 0, gainVal = 0.12) {
    if (!state.soundEnabled || !audioCtx) return;
    try {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const t = audioCtx.currentTime + startTime;

      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(gainVal, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(t);
      osc.stop(t + duration);
    } catch (e) {
      console.warn('Audio playback error:', e);
    }
  }

  function playResultSound(diff) {
    initAudio();
    if (!state.soundEnabled || !audioCtx) return;

    if (diff === 0) {
      // Fanfare for perfect guess: C5 -> E5 -> G5 -> C6
      playTone(523.25, 'triangle', 0.12, 0.00, 0.2);
      playTone(659.25, 'triangle', 0.12, 0.10, 0.2);
      playTone(783.99, 'triangle', 0.12, 0.20, 0.2);
      playTone(1046.50, 'triangle', 0.35, 0.30, 0.25);
    } else if (diff <= 3) {
      // Excellent sound: C5 -> G5
      playTone(523.25, 'sine', 0.15, 0.0, 0.18);
      playTone(783.99, 'sine', 0.25, 0.1, 0.2);
    } else if (diff <= 7) {
      // Great sound: E5
      playTone(659.25, 'sine', 0.2, 0.0, 0.15);
    } else if (diff <= 15) {
      // Good sound: gentle low tone
      playTone(440.00, 'sine', 0.18, 0.0, 0.12);
    } else {
      // Try again sound: lower dual tone
      playTone(330.00, 'triangle', 0.15, 0.0, 0.1);
      playTone(293.66, 'triangle', 0.2, 0.1, 0.1);
    }
  }

  function playTickSound() {
    initAudio();
    if (!state.soundEnabled || !audioCtx) return;
    playTone(880, 'sine', 0.05, 0.0, 0.08);
  }

  // --- DOM Elements ---
  const canvas = document.getElementById('angleCanvas');
  const ctx = canvas.getContext('2d');
  const overlayTag = document.getElementById('canvasOverlayTag');
  const roundIndicator = document.getElementById('roundIndicator');
  
  const guessForm = document.getElementById('guessForm');
  const guessInput = document.getElementById('guessInput');
  const submitBtn = document.getElementById('submitBtn');
  const nextBtn = document.getElementById('nextBtn');

  const resultPlaceholder = document.getElementById('resultPlaceholder');
  const resultContent = document.getElementById('resultContent');
  const resultBadge = document.getElementById('resultBadge');
  const roundScore = document.getElementById('roundScore');
  const diffDegrees = document.getElementById('diffDegrees');
  const userGuessValue = document.getElementById('userGuessValue');
  const actualAngleValue = document.getElementById('actualAngleValue');
  const angleTypeDesc = document.getElementById('angleTypeDesc');

  const statCount = document.getElementById('statCount');
  const statAvgDiff = document.getElementById('statAvgDiff');
  const statBestDiff = document.getElementById('statBestDiff');
  const statStreak = document.getElementById('statStreak');
  const historyList = document.getElementById('historyList');

  const rangeSelector = document.getElementById('rangeSelector');
  const orientationSelector = document.getElementById('orientationSelector');
  const modeSelector = document.getElementById('modeSelector');
  const soundToggleBtn = document.getElementById('soundToggleBtn');
  const soundIcon = document.getElementById('soundIcon');
  const resetStatsBtn = document.getElementById('resetStatsBtn');

  // Challenge Modal Elements
  const challengeModal = document.getElementById('challengeModal');
  const modalTotalScore = document.getElementById('modalTotalScore');
  const modalAvgError = document.getElementById('modalAvgError');
  const modalGrade = document.getElementById('modalGrade');
  const modalTrophy = document.getElementById('modalTrophy');
  const modalRestartBtn = document.getElementById('modalRestartBtn');
  const modalSwitchInfiniteBtn = document.getElementById('modalSwitchInfiniteBtn');

  // Confetti Canvas
  const confettiCanvas = document.getElementById('confettiCanvas');
  const cCtx = confettiCanvas ? confettiCanvas.getContext('2d') : null;

  // --- High DPI Canvas Setup ---
  function setupCanvasDPI(canvasElem, context) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvasElem.getBoundingClientRect();
    const logicalWidth = 480;
    const logicalHeight = 400;

    canvasElem.width = logicalWidth * dpr;
    canvasElem.height = logicalHeight * dpr;
    canvasElem.style.width = logicalWidth + 'px';
    canvasElem.style.height = logicalHeight + 'px';

    context.resetTransform?.();
    context.scale(dpr, dpr);
  }

  // --- Angle Generation Logic ---
  function generateNewAngle() {
    state.isAnswered = false;
    state.userAngle = null;

    // Angle generation: 5 to maxRange - 5
    const minA = 5;
    const maxA = state.maxRange - 5;
    state.actualAngle = Math.floor(Math.random() * (maxA - minA + 1)) + minA;

    // Base angle
    if (state.orientationMode === 'random') {
      state.baseAngle = Math.floor(Math.random() * 72) * 5; // 0, 5, 10 ... 355
    } else {
      state.baseAngle = 0; // Horizontal pointing right
    }

    // UI Updates
    updateRoundBadge();
    resetResultCard();

    guessInput.value = '';
    guessInput.disabled = false;
    guessInput.focus();

    submitBtn.classList.remove('hidden');
    nextBtn.classList.add('hidden');

    draw();
  }

  function updateRoundBadge() {
    if (state.gameMode === 'challenge10') {
      roundIndicator.textContent = `10문제 챌린지 (${state.challenge.round}/10)`;
      roundIndicator.style.background = '#0284c7';
    } else {
      roundIndicator.textContent = `연습 문제 #${state.currentRound}`;
      roundIndicator.style.background = '#4f46e5';
    }

    if (state.orientationMode === 'random') {
      overlayTag.textContent = '기준선: 랜덤 회전';
    } else {
      overlayTag.textContent = '기준선: 수평 (0°)';
    }
  }

  function resetResultCard() {
    resultPlaceholder.classList.remove('hidden');
    resultContent.classList.add('hidden');
  }

  // --- Canvas Rendering ---
  function degToRad(deg) {
    return (deg * Math.PI) / 180;
  }

  function draw() {
    const width = 480;
    const height = 400;
    ctx.clearRect(0, 0, width, height);

    const centerX = width / 2;
    const centerY = height / 2;
    const rayLength = 145;
    const arcRadius = 55;

    // 1. Draw subtle background guide circles
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, rayLength, 0, Math.PI * 2);
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(centerX, centerY, rayLength * 0.55, 0, Math.PI * 2);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    const startRad = degToRad(state.baseAngle);
    const endRad = degToRad(state.baseAngle + state.actualAngle);

    // 2. Draw Angle Arc Area & Stroke
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    // Canvas arc is clockwise when anticlockwise=false
    ctx.arc(centerX, centerY, arcRadius, startRad, endRad, false);
    ctx.closePath();
    ctx.fillStyle = state.isAnswered ? 'rgba(16, 185, 129, 0.16)' : 'rgba(79, 70, 229, 0.12)';
    ctx.fill();

    // Arc Border
    ctx.beginPath();
    ctx.arc(centerX, centerY, arcRadius, startRad, endRad, false);
    ctx.strokeStyle = state.isAnswered ? '#10b981' : '#4f46e5';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    // Special Right Angle Symbol if 90 degrees
    if (state.actualAngle === 90) {
      drawRightAngleSymbol(centerX, centerY, state.baseAngle, 22);
    }

    // 3. Draw Baseline Ray (기준선)
    const baseEndX = centerX + rayLength * Math.cos(startRad);
    const baseEndY = centerY + rayLength * Math.sin(startRad);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(baseEndX, baseEndY);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Baseline Arrow / Mark
    drawArrowHead(centerX, centerY, baseEndX, baseEndY, '#334155');
    ctx.restore();

    // 4. Draw Target Ray (정답 각도선)
    const targetEndX = centerX + rayLength * Math.cos(endRad);
    const targetEndY = centerY + rayLength * Math.sin(endRad);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(targetEndX, targetEndY);
    ctx.strokeStyle = state.isAnswered ? '#10b981' : '#4f46e5';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Arrow on target ray
    drawArrowHead(centerX, centerY, targetEndX, targetEndY, state.isAnswered ? '#10b981' : '#4f46e5');
    ctx.restore();

    // 5. If answered, overlay User's Guessed Ray (사용자 어림 각도)
    if (state.isAnswered && state.userAngle !== null) {
      const userRad = degToRad(state.baseAngle + state.userAngle);
      const userEndX = centerX + rayLength * Math.cos(userRad);
      const userEndY = centerY + rayLength * Math.sin(userRad);

      ctx.save();
      ctx.beginPath();
      ctx.setLineDash([6, 5]);
      ctx.moveTo(centerX, centerY);
      ctx.lineTo(userEndX, userEndY);
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.setLineDash([]); // Reset line dash

      // User Guessed Arc
      ctx.beginPath();
      ctx.arc(centerX, centerY, arcRadius + 18, startRad, userRad, false);
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      drawArrowHead(centerX, centerY, userEndX, userEndY, '#3b82f6');
      ctx.restore();

      // Label: Actual Angle
      drawAngleLabel(centerX, centerY, state.baseAngle, state.actualAngle, arcRadius + 32, `${state.actualAngle}° (정답)`, '#059669');

      // Label: User Angle (if different enough from actual angle)
      if (Math.abs(state.userAngle - state.actualAngle) >= 3) {
        drawAngleLabel(centerX, centerY, state.baseAngle, state.userAngle, arcRadius + 50, `${state.userAngle}° (어림)`, '#2563eb');
      }
    }

    // 6. Draw Vertex (꼭짓점)
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
  }

  function drawRightAngleSymbol(cx, cy, baseAngle, size) {
    const r1 = degToRad(baseAngle);
    const r2 = degToRad(baseAngle + 90);

    const x1 = cx + size * Math.cos(r1);
    const y1 = cy + size * Math.sin(r1);

    const x2 = cx + size * Math.cos(r1) + size * Math.cos(r2);
    const y2 = cy + size * Math.sin(r1) + size * Math.sin(r2);

    const x3 = cx + size * Math.cos(r2);
    const y3 = cy + size * Math.sin(r2);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.strokeStyle = state.isAnswered ? '#10b981' : '#4f46e5';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function drawArrowHead(fromX, fromY, toX, toY, color) {
    const angle = Math.atan2(toY - fromY, toX - fromX);
    const headLen = 10;
    ctx.beginPath();
    ctx.moveTo(toX, toY);
    ctx.lineTo(
      toX - headLen * Math.cos(angle - Math.PI / 6),
      toY - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      toX - headLen * Math.cos(angle + Math.PI / 6),
      toY - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawAngleLabel(cx, cy, baseAngle, angleVal, dist, text, color) {
    const midAngle = degToRad(baseAngle + angleVal / 2);
    const labelX = cx + dist * Math.cos(midAngle);
    const labelY = cy + dist * Math.sin(midAngle);

    ctx.save();
    ctx.font = 'bold 13px Pretendard, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Measure text for pill background
    const metrics = ctx.measureText(text);
    const paddingX = 8;
    const paddingY = 4;
    const bgW = metrics.width + paddingX * 2;
    const bgH = 20;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;

    roundRect(ctx, labelX - bgW / 2, labelY - bgH / 2, bgW, bgH, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.fillText(text, labelX, labelY + 0.5);
    ctx.restore();
  }

  function roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  // --- Guess Evaluation Logic ---
  function handleGuessSubmit() {
    if (state.isAnswered) return;

    const rawVal = guessInput.value.trim();
    if (rawVal === '') {
      guessInput.focus();
      return;
    }

    const guessed = parseInt(rawVal, 10);
    if (isNaN(guessed) || guessed < 0 || guessed > 360) {
      alert('0에서 360 사이의 각도를 숫자로 입력해 주세요.');
      guessInput.focus();
      return;
    }

    state.userAngle = guessed;
    state.isAnswered = true;

    const diff = Math.abs(guessed - state.actualAngle);
    const score = Math.max(0, 100 - diff * 3);

    // Audio & Confetti
    playResultSound(diff);
    if (diff <= 3) {
      triggerConfetti();
    }

    // Update Results UI
    showResult(diff, score);

    // Update Statistics
    updateStatistics(diff, score);

    // Challenge mode progress
    if (state.gameMode === 'challenge10') {
      state.challenge.totalScore += score;
      state.challenge.totalDiff += diff;
    }

    // Canvas Redraw with comparison overlay
    draw();

    // Toggle Buttons
    guessInput.disabled = true;
    submitBtn.classList.add('hidden');
    nextBtn.classList.remove('hidden');
    nextBtn.focus();
  }

  function showResult(diff, score) {
    resultPlaceholder.classList.add('hidden');
    resultContent.classList.remove('hidden');

    // Badge styling & text
    resultBadge.className = 'result-badge';
    if (diff === 0) {
      resultBadge.textContent = '🎯 완벽해요! (PERFECT)';
      resultBadge.classList.add('perfect');
    } else if (diff <= 3) {
      resultBadge.textContent = '🌟 놀라워요! (EXCELLENT)';
      resultBadge.classList.add('excellent');
    } else if (diff <= 7) {
      resultBadge.textContent = '👍 아주 잘했어요! (GREAT)';
      resultBadge.classList.add('great');
    } else if (diff <= 15) {
      resultBadge.textContent = '🙂 근접했어요! (GOOD)';
      resultBadge.classList.add('good');
    } else {
      resultBadge.textContent = '😅 다음엔 더 잘할 수 있어요!';
      resultBadge.classList.add('tryagain');
    }

    roundScore.textContent = `+${score}점`;
    diffDegrees.textContent = `${diff}°`;
    userGuessValue.textContent = `${state.userAngle}°`;
    actualAngleValue.textContent = `${state.actualAngle}°`;

    // Angle Classification Note
    const act = state.actualAngle;
    let typeName = '';
    let typeNote = '';
    if (act < 90) {
      typeName = '예각';
      typeNote = '0°보다 크고 90°보다 작은 각';
    } else if (act === 90) {
      typeName = '직각';
      typeNote = '정확히 90°인 각';
    } else if (act > 90 && act < 180) {
      typeName = '둔각';
      typeNote = '90°보다 크고 180°보다 작은 각';
    } else if (act === 180) {
      typeName = '평각';
      typeNote = '정확히 180°인 각';
    } else {
      typeName = '반사각 / 180° 초과 각';
      typeNote = '180°보다 크고 360°보다 작은 각';
    }

    angleTypeDesc.innerHTML = `💡 이 각도는 <strong>${typeName}</strong>(${typeNote})입니다.`;
  }

  function updateStatistics(diff, score) {
    state.stats.count++;
    state.stats.totalDiff += diff;

    if (state.stats.bestDiff === null || diff < state.stats.bestDiff) {
      state.stats.bestDiff = diff;
    }

    if (diff <= 3) {
      state.stats.currentStreak++;
      if (state.stats.currentStreak > state.stats.maxStreak) {
        state.stats.maxStreak = state.stats.currentStreak;
      }
    } else {
      state.stats.currentStreak = 0;
    }

    // Add to history
    state.stats.history.unshift({
      round: state.currentRound,
      user: state.userAngle,
      actual: state.actualAngle,
      diff: diff,
      score: score
    });

    if (state.stats.history.length > 20) {
      state.stats.history.pop();
    }

    // Render Stats
    statCount.textContent = state.stats.count;
    const avg = (state.stats.totalDiff / state.stats.count).toFixed(1);
    statAvgDiff.textContent = `${avg}°`;
    statBestDiff.textContent = `${state.stats.bestDiff}°`;
    statStreak.textContent = `${state.stats.currentStreak}연속`;

    renderHistory();
  }

  function renderHistory() {
    if (state.stats.history.length === 0) {
      historyList.innerHTML = '<div class="history-empty">아직 기록이 없습니다.</div>';
      return;
    }

    historyList.innerHTML = state.stats.history.map(item => {
      let diffClass = 'diff-far';
      if (item.diff === 0) diffClass = 'diff-perfect';
      else if (item.diff <= 3) diffClass = 'diff-close';
      else if (item.diff <= 10) diffClass = 'diff-medium';

      return `
        <div class="history-item">
          <div class="history-angles">
            <span>어림: <b>${item.user}°</b></span>
            <span>/</span>
            <span>정답: <b>${item.actual}°</b></span>
          </div>
          <span class="history-diff ${diffClass}">오차 ${item.diff}° (${item.score}점)</span>
        </div>
      `;
    }).join('');
  }

  function handleNextQuestion() {
    playTickSound();

    if (state.gameMode === 'challenge10') {
      if (state.challenge.round >= 10) {
        showChallengeResultModal();
        return;
      }
      state.challenge.round++;
    }

    state.currentRound++;
    generateNewAngle();
  }

  function showChallengeResultModal() {
    const totalScore = state.challenge.totalScore;
    const avgDiff = (state.challenge.totalDiff / 10).toFixed(1);

    modalTotalScore.textContent = `${totalScore}점 / 1000점`;
    modalAvgError.textContent = `${avgDiff}°`;

    let grade = '각도 꿈나무 🌱';
    let trophy = '🥉';
    if (avgDiff <= 2.5) {
      grade = '각도 마스터 🌟 (신급 정확도)';
      trophy = '🏆';
    } else if (avgDiff <= 5.0) {
      grade = '각도 달인 🥇 (뛰어난 눈썰미)';
      trophy = '🥇';
    } else if (avgDiff <= 9.0) {
      grade = '각도 탐험가 🥈 (우수한 실력)';
      trophy = '🥈';
    }

    modalGrade.textContent = grade;
    modalTrophy.textContent = trophy;
    challengeModal.classList.remove('hidden');
    triggerConfetti();
  }

  function resetChallenge() {
    state.challenge.round = 1;
    state.challenge.totalScore = 0;
    state.challenge.totalDiff = 0;
    state.currentRound = 1;
    challengeModal.classList.add('hidden');
    generateNewAngle();
  }

  // --- Confetti Particle System ---
  let confettiParticles = [];
  let confettiAnimId = null;

  function triggerConfetti() {
    if (!cCtx) return;
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;

    confettiParticles = [];
    const colors = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#ec4899'];
    for (let i = 0; i < 75; i++) {
      confettiParticles.push({
        x: window.innerWidth / 2 + (Math.random() - 0.5) * 200,
        y: window.innerHeight / 2 - 100,
        vx: (Math.random() - 0.5) * 12,
        vy: (Math.random() - 0.9) * 14,
        size: Math.random() * 8 + 5,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * 360,
        rotSpeed: (Math.random() - 0.5) * 10,
        opacity: 1
      });
    }

    if (!confettiAnimId) {
      animateConfetti();
    }
  }

  function animateConfetti() {
    if (!cCtx) return;
    cCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);

    confettiParticles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.35; // gravity
      p.rotation += p.rotSpeed;
      p.opacity -= 0.012;

      cCtx.save();
      cCtx.globalAlpha = Math.max(0, p.opacity);
      cCtx.translate(p.x, p.y);
      cCtx.rotate((p.rotation * Math.PI) / 180);
      cCtx.fillStyle = p.color;
      cCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      cCtx.restore();
    });

    confettiParticles = confettiParticles.filter(p => p.opacity > 0 && p.y < window.innerHeight + 50);

    if (confettiParticles.length > 0) {
      confettiAnimId = requestAnimationFrame(animateConfetti);
    } else {
      cCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
      confettiAnimId = null;
    }
  }

  // --- Event Listeners & Setup ---
  function initEvents() {
    // Form Submit
    guessForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!state.isAnswered) {
        handleGuessSubmit();
      } else {
        handleNextQuestion();
      }
    });

    submitBtn.addEventListener('click', handleGuessSubmit);
    nextBtn.addEventListener('click', handleNextQuestion);

    // Global Key Listener: Enter triggers next if answered
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        if (!challengeModal.classList.contains('hidden')) {
          resetChallenge();
        } else if (state.isAnswered) {
          handleNextQuestion();
        }
      }
    });

    // Pill Selector: Range
    rangeSelector.addEventListener('click', (e) => {
      const btn = e.target.closest('.pill');
      if (!btn) return;
      rangeSelector.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      state.maxRange = parseInt(btn.dataset.range, 10);
      generateNewAngle();
    });

    // Pill Selector: Orientation
    orientationSelector.addEventListener('click', (e) => {
      const btn = e.target.closest('.pill');
      if (!btn) return;
      orientationSelector.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      state.orientationMode = btn.dataset.orientation;
      generateNewAngle();
    });

    // Pill Selector: Game Mode
    modeSelector.addEventListener('click', (e) => {
      const btn = e.target.closest('.pill');
      if (!btn) return;
      modeSelector.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      state.gameMode = btn.dataset.mode;
      if (state.gameMode === 'challenge10') {
        resetChallenge();
      } else {
        state.currentRound = 1;
        generateNewAngle();
      }
    });

    // Sound Toggle
    soundToggleBtn.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      soundIcon.textContent = state.soundEnabled ? '🔊' : '🔇';
      if (state.soundEnabled) initAudio();
    });

    // Reset Stats
    resetStatsBtn.addEventListener('click', () => {
      if (confirm('통계 기록을 모두 초기화하시겠습니까?')) {
        state.stats = {
          count: 0,
          totalDiff: 0,
          bestDiff: null,
          currentStreak: 0,
          maxStreak: 0,
          history: []
        };
        statCount.textContent = '0';
        statAvgDiff.textContent = '0.0°';
        statBestDiff.textContent = '-';
        statStreak.textContent = '0';
        renderHistory();
      }
    });

    // Modal Actions
    modalRestartBtn.addEventListener('click', resetChallenge);
    modalSwitchInfiniteBtn.addEventListener('click', () => {
      modeSelector.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
      modeSelector.querySelector('[data-mode="infinite"]').classList.add('active');
      state.gameMode = 'infinite';
      challengeModal.classList.add('hidden');
      state.currentRound = 1;
      generateNewAngle();
    });

    // Responsive Canvas Resize
    window.addEventListener('resize', () => {
      setupCanvasDPI(canvas, ctx);
      draw();
    });
  }

  // --- Initializer ---
  function init() {
    setupCanvasDPI(canvas, ctx);
    initEvents();
    generateNewAngle();
  }

  init();
})();
