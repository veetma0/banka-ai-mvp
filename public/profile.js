import { matchesGameName } from './hub.js';

const pixelPlayer = `<svg class="player-pixel" aria-hidden="true" viewBox="0 0 32 32" shape-rendering="crispEdges"><path fill="#d3b9eb" d="M0 0h32v32H0z"/><path fill="#b396ce" d="M0 22h3v-3h3v-3h3v-3h3v-3h3V7h3V4h3V1h3V0h8v32H0z"/><path fill="#25232b" d="M4 32v-4h3v-3h5v-3H9v-3H7V7h3V4h3v3h6V4h3v3h3v12h-2v3h-3v3h5v3h3v4z"/><path fill="#52495c" d="M10 7h3v3h-3zm9 0h3v3h-3zM7 28h5v-3h3v3h-3v4H7z"/><path fill="#bff575" d="M10 13h5v3h-5zm8 0h5v3h-5z"/><path fill="#74677d" d="M14 19h4v2h-4z"/></svg>`;
const camera = `<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3.5"/></svg>`;
const avatarMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
const fileHint = 'JPG, PNG или WebP до 8 МБ';

export function avatarMarkup(profile, esc) {
  const url = profile?.avatar;
  return typeof url === 'string' && url.startsWith('data:image/jpeg;base64,')
    ? `<img src="${esc(url)}" alt="">`
    : pixelPlayer;
}

async function makeAvatar(file) {
  if (!avatarMimeTypes.includes(file.type)) throw new Error('Выбери фото в формате JPG, PNG или WebP.');
  if (!file.size || file.size > 8 * 1024 * 1024) throw new Error('Выбери фото размером до 8 МБ.');
  const source = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Не удалось прочитать файл. Попробуй другое фото.'));
    reader.readAsDataURL(file);
  });
  const photo = new Image();
  photo.src = source;
  try { await photo.decode(); }
  catch { throw new Error('Не удалось открыть изображение. Попробуй другое фото.'); }
  const side = Math.min(photo.naturalWidth, photo.naturalHeight);
  if (!side) throw new Error('Это изображение пустое.');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Браузер не смог обработать фото.');
  // Fit the existing profile API budget even for detailed or noisy photographs.
  for (const size of [192, 144, 96]) {
    canvas.width = canvas.height = size;
    context.fillStyle = '#242529';
    context.fillRect(0, 0, size, size);
    context.imageSmoothingQuality = 'high';
    context.drawImage(photo, (photo.naturalWidth - side) / 2, (photo.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    for (const quality of [0.83, 0.65, 0.45]) {
      const avatar = canvas.toDataURL('image/jpeg', quality);
      if (avatar.startsWith('data:image/jpeg;base64,') && avatar.length <= 12000) return avatar;
    }
  }
  throw new Error('Не удалось уменьшить фото. Попробуй другое изображение.');
}

export function showProfile({state, api, openDialog, closeModal, refresh, refreshAvatar, toast, esc, ic}) {
  const {profile, user, games} = state;
  const platforms = [...new Set(games.flatMap(game => game.platforms))];
  const genres = [...new Set([...games.flatMap(game => game.genres), ...profile.genres])].sort((a,b) => a.localeCompare(b,'ru'));
  const availableGames = new Map(games.filter(game => game.status !== 'upcoming').map(game => [game.id,game]));
  const byId = new Map(games.map(game => [game.id,game]));
  const titles = new Map([...availableGames].map(([id,game]) => [id,game.title]));
  for (const id of [...profile.played,profile.playing]) if (id && !titles.has(id)) titles.set(id, byId.get(id)?.title || id);
  const library = [...titles].sort((a,b) => a[1].localeCompare(b[1],'ru'));

  function numeric(name, label, min, max, placeholder) {
    return `<label class="player-field"><span>${label}</span><input type="number" name="${name}" inputmode="${name === 'players' ? 'numeric' : 'decimal'}" min="${min}" max="${max}" step="${name === 'players' ? '1' : 'any'}" value="${esc(profile[name])}" placeholder="${placeholder}"></label>`;
  }
  const login = `<form id="banka-login" class="player-login" hidden><div class="player-login-fields">
    <label class="player-field"><span>Логин</span><input name="username" value="admin" required maxlength="40" autocapitalize="none" spellcheck="false" autocomplete="username"></label>
    <label class="player-field"><span>Пароль</span><input name="password" type="password" value="admin" required maxlength="100" autocomplete="current-password"></label>
    <button class="secondary" type="submit">Войти</button></div><p>Демодоступ · admin / admin</p></form>`;
  const tabs = [['settings','sliders','Подбор'],['genres','layers','Жанры'],['library','book','Мои игры']];
  openDialog(`<article class="player-sheet">
    <header class="player-banner"><h2>Профиль<br>игрока</h2></header>
    <section class="player-account" aria-label="Аккаунт">
      <div class="player-identity">
        <button type="button" class="player-photo-button" aria-label="${profile.avatar ? 'Сменить' : 'Загрузить'} фото профиля" id="banka-photo">
          <span class="player-portrait">${avatarMarkup(profile, esc)}</span><span class="player-camera">${camera}</span>
        </button><div class="player-name"><h3>${user.isDemo ? 'admin' : 'Гость'}</h3>
        <div class="player-photo-links"><button class="player-link" type="button" id="banka-photo-link">${profile.avatar ? 'Сменить фото' : 'Загрузить фото'}</button>
          <button type="button" class="player-remove" id="banka-photo-remove" ${profile.avatar ? '' : 'hidden'}>Удалить фото</button></div>
        </div><button class="player-account-button" type="button" id="banka-account-action" ${user.isDemo ? '' : 'aria-controls="banka-login" aria-expanded="false"'}>${ic(user.isDemo ? 'logout' : 'user',15)}${user.isDemo ? 'Выйти' : 'Демовход'}</button>
      </div>
      <input type="file" accept="image/jpeg,image/png,image/webp" id="banka-photo-file" hidden>
      <p class="player-file-note" id="banka-photo-note" role="status">${fileHint}</p>
      ${user.isDemo ? '' : login}
    </section>
    <form id="banka-preferences" class="player-form">
      <div role="tablist" aria-label="Разделы профиля" class="player-tabs">${tabs.map(([id,icon,label],index)=>`<button id="player-tab-${id}" type="button" role="tab" aria-selected="${index===0}" aria-controls="player-pane-${id}" tabindex="${index === 0 ? 0 : -1}">${ic(icon,16)}${label}</button>`).join('')}</div>
      <section id="player-pane-settings" role="tabpanel" aria-labelledby="player-tab-settings" class="player-pane">
        <div class="player-settings-grid">
          <label class="player-field"><span>Игровая платформа</span><select name="platform"><option value="">Любая</option>${platforms.map(p => `<option value="${esc(p)}" ${profile.platform === p ? 'selected' : ''}>${esc(p === 'PC' ? 'ПК (Windows)' : p)}</option>`).join('')}</select></label>
          ${numeric('players','Количество игроков',1,256,'Любое')}
          ${numeric('budget','Бюджет, до ₽',0,1000000,'Любой')}
          ${numeric('hours','Прохождение, до часов',1,5000,'Любая')}
        </div>
        <label class="player-rig player-field"><span>${ic('cpu',17)} Мой компьютер</span><input name="hardware" maxlength="240" placeholder="Ryzen 5 3600, GTX 1660, 16 ГБ" value="${esc(profile.hardware)}"><small>Напарник учтёт характеристики при подборе игр.</small></label>
      </section>
      <section id="player-pane-genres" role="tabpanel" aria-labelledby="player-tab-genres" class="player-pane" hidden>
        <h3>Любимые жанры</h3><p class="player-explain">Можно выбрать несколько.</p>
        <div class="player-genres">${genres.map(g => `<label><input type="checkbox" name="genres" value="${esc(g)}" ${profile.genres.includes(g) ? 'checked' : ''}><span>${ic('check',13)}${esc(g)}</span></label>`).join('')}</div>
      </section>
      <section id="player-pane-library" role="tabpanel" aria-labelledby="player-tab-library" class="player-pane" hidden>
        <label class="player-field"><span>Сейчас играю</span><select name="playing"><option value="">Не выбрано</option>${library.filter(([id]) => availableGames.has(id) || id === profile.playing).map(([id,title])=>`<option value="${esc(id)}" ${id===profile.playing?'selected':''}>${esc(title)}</option>`).join('')}</select></label>
        <h3 class="player-list-title">Пройденные игры <span id="banka-played-count">${profile.played.length}</span></h3>
        <p class="player-explain">Отметь пройденные игры, чтобы пропустить их в новых подборках.</p>
        <label class="player-search">${ic('search',16)}<input type="search" id="banka-played-search" aria-label="Поиск по пройденным играм" placeholder="Найти игру"></label>
        <div class="player-games">${library.filter(([id]) => availableGames.has(id) || profile.played.includes(id)).map(([id,title]) => `<label class="player-game"><input type="checkbox" name="played" value="${esc(id)}" ${profile.played.includes(id) ? 'checked' : ''}><span>${esc(title)}</span>${ic('check',14)}</label>`).join('')}</div><p id="banka-game-missing" class="player-explain" hidden>Игры с таким названием нет.</p>
      </section>
      <footer class="player-bottom"><span>${ic('bookmark',16)} В избранном <b>${state.favorites.length}</b></span><button type="submit" class="primary">${ic('check',17)} Сохранить настройки</button></footer>
    </form>
    <p role="alert" id="banka-profile-error" class="player-error" hidden></p>
  </article>`, 'Профиль игрока');

  const dialog = document.getElementById('modal');
  const find = id => dialog.querySelector('#' + id);
  const error = find('banka-profile-error');
  const account = find('banka-account-action');
  const loginForm = find('banka-login');
  const form = find('banka-preferences');
  const file = find('banka-photo-file');
  const photoButton = find('banka-photo');
  const photoLink = find('banka-photo-link');
  const removePhoto = find('banka-photo-remove');
  const photoNote = find('banka-photo-note');
  let busy = false;

  function setBusy(value) {
    busy = value;
    for (const button of dialog.querySelectorAll('button[type="submit"], #banka-account-action, #banka-photo, #banka-photo-link, #banka-photo-remove')) button.disabled = value;
    form.setAttribute('aria-busy', String(value));
  }
  function reportFailure(message) {
    error.textContent = message;
    error.hidden = false;
    error.scrollIntoView({block:'nearest'});
  }
  async function submit(action, success) {
    if (busy) return;
    setBusy(true);
    error.hidden = true;
    try {
      Object.assign(state, await action());
      if (form.isConnected && dialog.open) closeModal();
      refresh();
      toast(success);
    } catch (e) {
      if (form.isConnected) reportFailure(e.message || 'Не удалось сохранить изменения. Попробуй ещё раз.');
    } finally {
      if (form.isConnected) setBusy(false);
    }
  }

  async function updateAvatar(selectedFile) {
    if (busy) return;
    setBusy(true);
    error.hidden = true;
    photoNote.textContent = 'Сохраняем фото…';
    try {
      const avatar = selectedFile ? await makeAvatar(selectedFile) : '';
      if (!form.isConnected || !dialog.open) return;
      const result = await api('profile','PATCH',{avatar});
      if (state.user.isDemo !== user.isDemo) return;
      // A reopened form may already have saved other preferences.
      state.profile.avatar = result.profile.avatar;
      refreshAvatar();
      if (!form.isConnected) return;
      photoButton.querySelector('.player-portrait').innerHTML = avatarMarkup(state.profile, esc);
      photoButton.setAttribute('aria-label', avatar ? 'Сменить фото профиля' : 'Загрузить фото профиля');
      photoLink.textContent = avatar ? 'Сменить фото' : 'Загрузить фото';
      removePhoto.hidden = !avatar;
      photoNote.textContent = avatar ? 'Фото профиля обновлено' : 'Фото удалено';
    } catch(e) {
      photoNote.textContent = e.message || 'Не удалось сохранить фото. Попробуй ещё раз.';
    } finally {
      if (form.isConnected) setBusy(false);
    }
  }
  photoButton.addEventListener('click', () => file.click());
  photoLink.addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const selected = file.files[0];
    file.value = '';
    if (selected) void updateAvatar(selected);
  });
  removePhoto.addEventListener('click', () => void updateAvatar(null));
  account.addEventListener('click', () => {
    if (user.isDemo) { void submit(() => api('logout','POST'), 'Гостевой профиль восстановлен'); return; }
    loginForm.hidden = !loginForm.hidden;
    account.setAttribute('aria-expanded', String(!loginForm.hidden));
    if (!loginForm.hidden) loginForm.elements.username.focus();
  });
  loginForm?.addEventListener('submit', event => {
    event.preventDefault();
    const credentials = Object.fromEntries(new FormData(loginForm));
    void submit(() => api('login','POST',credentials), 'Демопрофиль открыт');
  });

  const tabButtons = [...form.querySelectorAll('[role="tab"]')];
  function activateTab(active) {
    for (const button of tabButtons) {
      const selected = button === active;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
      find(button.getAttribute('aria-controls')).hidden = !selected;
    }
  }
  for (const [index,button] of tabButtons.entries()) {
    button.addEventListener('click', () => activateTab(button));
    button.addEventListener('keydown', event => {
      const last = tabButtons.length - 1;
      const next = {ArrowLeft:(index+last)%tabButtons.length, ArrowRight:(index+1)%tabButtons.length, Home:0, End:last}[event.key];
      if (next === undefined) return;
      event.preventDefault();
      activateTab(tabButtons[next]);
      tabButtons[next].focus();
    });
  }
  const gameRows = [...form.querySelectorAll('.player-game')];
  const gameSearch = find('banka-played-search');
  gameSearch.addEventListener('keydown', event => {
    if (event.key === 'Enter') event.preventDefault();
  });
  gameSearch.addEventListener('input', event => {
    const query = event.target.value;
    for (const row of gameRows) {
      const game = byId.get(row.querySelector('input').value) || {title:row.textContent};
      row.hidden = !matchesGameName(game, query);
    }
    find('banka-game-missing').hidden = gameRows.some(row => !row.hidden);
  });
  form.addEventListener('change', event => {
    if (event.target.name === 'played') find('banka-played-count').textContent = String(form.querySelectorAll('input[name="played"]:checked').length);
  });
  form.addEventListener('invalid', event => {
    const pane = event.target.closest('[role="tabpanel"]');
    if (pane?.hidden) activateTab(find(pane.getAttribute('aria-labelledby')));
  }, true);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const fields = new FormData(form);
    const number = name => fields.get(name) === '' ? null : Number(fields.get(name));
    const changes = {
      playing: fields.get('playing'), platform: fields.get('platform'), genres: fields.getAll('genres'), played: fields.getAll('played'),
      players: number('players'), budget: number('budget'), hours: number('hours'), hardware: fields.get('hardware').trim()
    };
    void submit(() => api('profile','PATCH',changes), 'Предпочтения сохранены');
  });
}
