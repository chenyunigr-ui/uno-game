// UNO Mini Game - Simple single human vs 3 AI players
(function(){
  const COLORS = ["Red","Yellow","Green","Blue"];
  const VALUES = [0,1,2,3,4,5,6,7,8,9];
  const ACTIONS = ["Skip","Reverse","Draw Two"];
  const WILDS = ["Wild","Wild Draw Four"];

  function log(msg){
    const area = document.getElementById('logArea');
    const div = document.createElement('div');
    div.className = 'log-line';
    div.textContent = msg;
    area.appendChild(div);
    area.scrollTop = area.scrollHeight;
  }

  function makeDeck(){
    const deck = [];
    for(const color of COLORS){
      deck.push({color, value: 0, type: 'number'}); // one 0
      for(const v of VALUES.slice(1)){ // two of each 1-9
        deck.push({color, value: v, type: 'number'});
        deck.push({color, value: v, type: 'number'});
      }
      for(const a of ACTIONS){ // two of each action
        deck.push({color, value: a, type: 'action'});
        deck.push({color, value: a, type: 'action'});
      }
    }
    for(const w of WILDS){ // 4 wilds each
      for(let i=0;i<4;i++) deck.push({color: null, value: w, type: 'wild'});
    }
    return shuffle(deck);
  }

  function shuffle(arr){
    for(let i=arr.length-1;i>0;i--){
      const j = Math.floor(Math.random()*(i+1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function drawCards(deck, n){
    const cards = [];
    for(let i=0;i<n;i++){
      if(deck.length === 0) break;
      cards.push(deck.pop());
    }
    return cards;
  }

  function cardToText(card){
    if(card.type === 'number') return `${card.color} ${card.value}`;
    if(card.type === 'action') return `${card.color} ${card.value}`;
    return `${card.value}`; // wilds
  }

  function isPlayable(card, topCard, currentColor){
    if(card.type === 'wild') return true;
    return card.color === currentColor || card.color === topCard.color || card.value === topCard.value;
  }

  function nextIndex(state){
    const n = state.players.length;
    return (state.current + state.direction + n) % n;
  }

  function replenishIfNeeded(state){
    if(state.deck.length === 0){
      // Move all but top of discard into deck and shuffle
      const top = state.discard[state.discard.length - 1];
      const rest = state.discard.slice(0, -1);
      state.discard = [top];
      state.deck = shuffle(rest);
      log('牌堆已用尽，重新洗牌。');
    }
  }

  const ui = {
    labels: {
      currentPlayer: document.getElementById('currentPlayerLabel'),
      currentColor: document.getElementById('currentColorLabel'),
      topCard: document.getElementById('topCardLabel'),
    },
    areas: {
      discard: document.getElementById('discardArea'),
      players: document.getElementById('playersArea'),
      hand: document.getElementById('handArea'),
    },
    buttons: {
      draw: document.getElementById('drawBtn'),
      newGame: document.getElementById('newGameBtn'),
    },
    modal: document.getElementById('colorPicker'),
  };

  const state = {
    players: [], // {name, hand: Card[], ai: boolean}
    deck: [],
    discard: [],
    direction: 1,
    current: 0,
    currentColor: null,
    winner: null,
    awaitingColorChoice: null, // {playerIndex, card}
    runningAI: false,
    difficulty: 'normal',
  };

  function setupGame(){
    state.deck = makeDeck();
    state.discard = [];
    state.direction = 1;
    state.current = 0;
    state.currentColor = null;
    state.winner = null;
    state.awaitingColorChoice = null;

    // Read difficulty from UI
    const sel = document.getElementById('difficultySelect');
    state.difficulty = sel ? sel.value : 'normal';
    log(`AI难度：${difficultyLabel(state.difficulty)}`);

    state.players = [
      { name: '你', hand: drawCards(state.deck, 7), ai: false },
      { name: '玩家 2', hand: drawCards(state.deck, 7), ai: true },
      { name: '玩家 3', hand: drawCards(state.deck, 7), ai: true },
      { name: '玩家 4', hand: drawCards(state.deck, 7), ai: true },
    ];

    // Flip first discard; if wild draw four on start, treat as wild only
    let first = state.deck.pop();
    while(first.type === 'wild' && first.value === 'Wild Draw Four'){
      state.deck.unshift(first); // put back and try another
      first = state.deck.pop();
    }
    state.discard.push(first);
    state.currentColor = first.type === 'wild' ? COLORS[Math.floor(Math.random()*COLORS.length)] : first.color;

    log(`游戏开始！首张弃牌：${cardToText(first)}，当前颜色：${state.currentColor}`);
    render();

    // If first card has an effect, apply to next player
    if(first.type === 'action'){
      applyActionEffect(first, /*justStarted*/true);
    }

    // If current player is AI at start (due to skip), run AI turns
    runTurnsIfAI();
  }

  function render(){
    const currentPlayer = state.players[state.current];
    ui.labels.currentPlayer.textContent = `${currentPlayer.name}`;
    ui.labels.currentColor.textContent = state.currentColor || '-';
    ui.labels.currentColor.className = `color-chip ${colorClass(state.currentColor)}`;

    const top = state.discard[state.discard.length-1];
    ui.labels.topCard.textContent = cardToText(top);
    ui.areas.discard.textContent = cardToText(top);

    // Players area
    ui.areas.players.innerHTML = '';
    state.players.forEach((p, idx) => {
      const div = document.createElement('div');
      div.className = 'player' + (idx === state.current ? ' active' : '');
      const h3 = document.createElement('h3');
      h3.textContent = `${p.name}`;
      const cnt = document.createElement('div');
      cnt.textContent = `手牌数量：${p.hand.length}`;
      div.appendChild(h3);
      div.appendChild(cnt);
      ui.areas.players.appendChild(div);
    });

    // Hand
    ui.areas.hand.innerHTML = '';
    const playableIdx = [];
    const topCard = state.discard[state.discard.length - 1];
    const isYourTurn = state.current === 0 && !state.awaitingColorChoice && !state.winner;
    state.players[0].hand.forEach((card, idx) => {
      const btn = document.createElement('button');
      btn.className = `card ${cardClass(card)}`;
      btn.textContent = cardToText(card);
      const canPlay = isPlayable(card, topCard, state.currentColor);
      if(isYourTurn && canPlay) { btn.classList.add('playable'); playableIdx.push(idx); }
      btn.disabled = !isYourTurn || !canPlay;
      btn.addEventListener('click', () => {
        if(!isYourTurn) return;
        if(!isPlayable(card, topCard, state.currentColor)){
          log('这张牌不能出。');
          return;
        }
        playCard(0, idx);
      });
      ui.areas.hand.appendChild(btn);
    });

    // Draw button
    ui.buttons.draw.disabled = state.current !== 0 || !!state.awaitingColorChoice || !!state.winner;

    // If AI's turn and not already running, auto-run AI turn chain
    if(state.players[state.current].ai && !state.winner && !state.awaitingColorChoice && !state.runningAI){
      setTimeout(() => runTurnsIfAI(), 0);
    }
  }

  function colorClass(c){
    if(!c) return '';
    const m = { Red: 'red', Yellow: 'yellow', Green: 'green', Blue: 'blue' };
    return m[c] || '';
  }
  function cardClass(card){
    if(card.type === 'wild') return 'wild';
    return colorClass(card.color) || '';
  }

  function ensureWinnerCheck(playerIndex){
    const p = state.players[playerIndex];
    if(p.hand.length === 0){
      state.winner = p.name;
      log(`🎉 ${p.name} 获胜！`);
    } else if(p.hand.length === 1){
      log(`${p.name} 只剩一张牌（UNO）！`);
    }
  }

  function playCard(playerIndex, handIndex, chosenColor){
    const player = state.players[playerIndex];
    const card = player.hand.splice(handIndex, 1)[0];
    state.discard.push(card);

    if(card.type === 'wild'){
      const color = chosenColor || (player.ai ? aiChooseColor(player) : null);
      if(!color){
        // Human must choose
        state.awaitingColorChoice = { playerIndex, cardIndexOnDiscard: state.discard.length-1 };
        showColorPicker();
        render();
        return;
      }
      state.currentColor = color;
      log(`${player.name} 出牌：${cardToText(card)}，选择颜色为 ${color}`);
      if(card.value === 'Wild Draw Four'){
        const ni = nextIndex(state);
        drawIntoHand(ni, 4);
        log(`${state.players[ni].name} 需要摸 4 张牌并跳过回合。`);
        // 跳过被惩罚的玩家
        state.current = nextIndex(state);
        state.current = nextIndex(state);
      } else {
        state.current = nextIndex(state);
      }
    } else if(card.type === 'action'){
      state.currentColor = card.color;
      log(`${player.name} 出牌：${cardToText(card)}`);
      applyActionEffect(card, false);
    } else {
      state.currentColor = card.color;
      log(`${player.name} 出牌：${cardToText(card)}`);
      state.current = nextIndex(state);
    }

    ensureWinnerCheck(playerIndex);
    render();
    runTurnsIfAI();
  }

  function applyActionEffect(card, justStarted){
    if(card.value === 'Skip'){
      const skipped = nextIndex(state);
      log(`${state.players[skipped].name} 被跳过。`);
      // 跳过该玩家并将回合推进到其后的下一个
      state.current = nextIndex(state);
      state.current = nextIndex(state);
    } else if(card.value === 'Reverse'){
      if(state.players.length === 2){
        // In 2-player game, reverse acts like skip
        const skipped = nextIndex(state);
        log(`反转等效为跳过：${state.players[skipped].name} 被跳过。`);
        state.current = nextIndex(state);
        state.current = nextIndex(state);
      } else {
        state.direction *= -1;
        log(`出牌方向反转。`);
        state.current = nextIndex(state);
      }
    } else if(card.value === 'Draw Two'){
      const ni = nextIndex(state);
      drawIntoHand(ni, 2);
      log(`${state.players[ni].name} 需要摸 2 张牌并跳过回合。`);
      // 跳过被惩罚的玩家
      state.current = nextIndex(state);
      state.current = nextIndex(state);
    } else {
      // number card at start - nothing special
      if(justStarted){
        state.current = nextIndex(state);
      }
    }
  }

  function drawIntoHand(playerIndex, n){
    replenishIfNeeded(state);
    const cards = drawCards(state.deck, n);
    state.players[playerIndex].hand.push(...cards);
  }

  function aiChooseColor(player){
    const counts = {Red:0,Yellow:0,Green:0,Blue:0};
    for(const c of player.hand){ if(c.color) counts[c.color]++; }
    let best = 'Red';
    let max = -1;
    for(const k of COLORS){ if(counts[k] > max){ max = counts[k]; best = k; } }
    return best;
  }

  function difficultyLabel(d){
    return d === 'easy' ? '简单' : d === 'hard' ? '困难' : '普通';
  }
  function randChoice(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
  function dominantColor(player){
    const counts = {Red:0,Yellow:0,Green:0,Blue:0};
    for(const c of player.hand){ if(c.color) counts[c.color]++; }
    let best = 'Red', max = -1;
    for(const k of COLORS){ if(counts[k] > max){ max = counts[k]; best = k; } }
    return best;
  }
  function scorePlayableCard(card, player, top){
    let score = 0;
    if(card.type === 'number') score = 1;
    else if(card.type === 'action'){
      if(card.value === 'Skip') score = 3;
      else if(card.value === 'Reverse') score = (state.players.length === 2 ? 3 : 2);
      else if(card.value === 'Draw Two') score = 4;
    } else if(card.type === 'wild'){
      score = (card.value === 'Wild Draw Four' ? 6 : 5);
    }
    // prefer keeping dominant color
    if(card.color && card.color === dominantColor(player)) score += 1;
    // if next player is close to UNO, prioritize penalizing cards
    const next = state.players[nextIndex(state)];
    if(next && next.hand.length <= 2){
      if(card.type === 'action' && (card.value === 'Skip' || card.value === 'Draw Two')) score += 2;
      if(card.type === 'wild' && card.value === 'Wild Draw Four') score += 2;
    }
    // small bonus for matching top value to potentially change color less
    if(card.type !== 'wild' && card.value === top.value) score += 1;
    return score;
  }

  function aiTakeTurn(){
    const idx = state.current;
    const player = state.players[idx];
    if(!player.ai) return;
    const top = state.discard[state.discard.length - 1];
    const diff = state.difficulty || 'normal';

    // collect playable
    const playable = [];
    for(let i=0;i<player.hand.length;i++){
      const card = player.hand[i];
      if(isPlayable(card, top, state.currentColor)) playable.push({i, card});
    }

    if(diff === 'easy'){
      if(playable.length > 0){
        const pick = randChoice(playable);
        if(pick.card.type === 'wild'){
          const color = randChoice(COLORS);
          playCard(idx, pick.i, color);
        } else {
          playCard(idx, pick.i);
        }
        return;
      }
      // no playable: draw one and END turn (do not auto play drawn card)
      drawIntoHand(idx, 1);
      const drawn = player.hand[player.hand.length-1];
      log(`${player.name} 摸牌（不再立即出牌）：${cardToText(drawn)}`);
      state.current = nextIndex(state);
      render();
      return;
    }

    if(diff === 'hard'){
      if(playable.length > 0){
        // pick highest scoring card
        playable.sort((a,b) => scorePlayableCard(b.card, player, top) - scorePlayableCard(a.card, player, top));
        const pick = playable[0];
        if(pick.card.type === 'wild'){
          const color = aiChooseColor(player);
          playCard(idx, pick.i, color);
        } else {
          playCard(idx, pick.i);
        }
        return;
      }
      // draw and END turn (do not auto play drawn card)
      drawIntoHand(idx, 1);
      const drawn = player.hand[player.hand.length-1];
      log(`${player.name} 摸牌（不再立即出牌）：${cardToText(drawn)}`);
      state.current = nextIndex(state);
      render();
      return;
    }

    // normal: current behavior (first playable)
    for(let i=0;i<player.hand.length;i++){
      const card = player.hand[i];
      if(isPlayable(card, top, state.currentColor)){
        if(card.type === 'wild'){
          const color = aiChooseColor(player);
          playCard(idx, i, color);
        } else {
          playCard(idx, i);
        }
        return;
      }
    }
    // Draw one and END turn (do not auto play drawn card)
    drawIntoHand(idx, 1);
    const drawn = player.hand[player.hand.length-1];
    log(`${player.name} 摸牌（不再立即出牌）：${cardToText(drawn)}`);
    state.current = nextIndex(state);
    render();
  }

  function runTurnsIfAI(){
    // Prevent re-entrancy
    if(state.runningAI) return;
    state.runningAI = true;
    // Run AI turns until it's human's turn or game has winner or awaiting color
    let guard = 100; // prevent infinite
    while(state.players[state.current].ai && !state.winner && !state.awaitingColorChoice && guard-- > 0){
      aiTakeTurn();
    }

    // If it's human's turn and they have no playable cards, auto draw once (do not auto play)
    if(state.current === 0 && !state.winner && !state.awaitingColorChoice){
      const top = state.discard[state.discard.length - 1];
      const hand = state.players[0].hand;
      const canPlay = hand.some(c => isPlayable(c, top, state.currentColor));
      if(!canPlay){
        drawIntoHand(0, 1);
        const drawn = state.players[0].hand[state.players[0].hand.length - 1];
        log(`你没有可出的牌，自动摸一张：${cardToText(drawn)}`);
        if(isPlayable(drawn, top, state.currentColor)){
          log('该牌可出，你可以选择打出。');
          render();
          // 保持你的回合以便你自行出牌
        } else {
          state.current = nextIndex(state);
          render();
          // Continue AI turns if applicable
          runTurnsIfAI();
        }
      }
    }
    state.runningAI = false;
  }

  function showColorPicker(){ ui.modal.classList.remove('hidden'); }
  function hideColorPicker(){ ui.modal.classList.add('hidden'); }

  function handleColorChoice(color){
    const info = state.awaitingColorChoice;
    if(!info) return;
    hideColorPicker();
    state.awaitingColorChoice = null;
    state.currentColor = color;
    log(`你选择颜色为 ${color}`);
    // After choosing color for Wild / Wild Draw Four, advance turn
    const lastCard = state.discard[state.discard.length-1];
    if(lastCard.value === 'Wild Draw Four'){
      const ni = nextIndex(state);
      drawIntoHand(ni, 4);
      log(`${state.players[ni].name} 需要摸 4 张牌并跳过回合。`);
      // 跳过被惩罚的玩家
      state.current = nextIndex(state);
      state.current = nextIndex(state);
    } else {
      state.current = nextIndex(state);
    }
    ensureWinnerCheck(0);
    render();
    runTurnsIfAI();
  }

  function onDrawClicked(){
    if(state.current !== 0 || state.winner || state.awaitingColorChoice) return;
    const top = state.discard[state.discard.length - 1];
    drawIntoHand(0, 1);
    const drawn = state.players[0].hand[state.players[0].hand.length-1];
    log(`你摸了一张牌：${cardToText(drawn)}`);
    if(isPlayable(drawn, top, state.currentColor)){
      // 不再自动打出，保留回合让你自己选择
      log('该牌可出，你可以选择打出。');
      render();
    } else {
      state.current = nextIndex(state);
      render();
      runTurnsIfAI();
    }
  }

  // Wire up UI
  ui.buttons.draw.addEventListener('click', onDrawClicked);
  ui.buttons.newGame.addEventListener('click', () => { setupGame(); });
  ui.modal.addEventListener('click', (e) => {
    if(e.target === ui.modal) hideColorPicker();
  });
  ui.modal.querySelectorAll('[data-color]').forEach(btn => {
    btn.addEventListener('click', () => handleColorChoice(btn.dataset.color));
  });

  // Start game
  setupGame();

  // expose for debugging
  window.UNO_STATE = state;
})();