export function showProfile({state, api, openDialog, closeModal, refresh, toast, esc, ic}) {
  const {profile, user, games} = state;
  const platforms = [...new Set([...games.flatMap(game => game.platforms), profile.platform].filter(Boolean))];
  const genres = [...new Set([...games.flatMap(game => game.genres), ...profile.genres])];
  const titles = new Map(games.map(game => [game.id, game.title]));
  for (const id of profile.played) if (!titles.has(id)) titles.set(id, id);

  function chips(name, options, selected) {
    return options.map(([value, label]) => `<label><input type="checkbox" name="${name}" value="${esc(value)}" ${selected.includes(value) ? 'checked' : ''}><span>${esc(label)}</span></label>`).join('');
  }
  function numeric(name, label, min, max, placeholder) {
    return `<label class="form-field"><span>${label}</span><input type="number" inputmode="numeric" name="${name}" min="${min}" max="${max}" step="${name === 'players' ? '1' : 'any'}" value="${esc(profile[name])}" placeholder="${placeholder}"></label>`;
  }
  const login = `<form id="banka-login" autocomplete="off" hidden>
    <div class="form-grid">
      <label class="form-field"><span>Логин</span><input name="username" value="admin" required maxlength="40" autocapitalize="none" spellcheck="false"></label>
      <label class="form-field"><span>Пароль</span><input name="password" type="password" value="admin" required maxlength="100" autocomplete="off"></label>
    </div><button class="primary" type="submit">Войти в демопрофиль ${ic('arrow',15)}</button>
    <p class="sub">Данные для входа — admin / admin</p>
  </form>`;
  openDialog(`<div class="modal-pad">
    <h2 class="modal-title">Профиль игрока</h2>
    <div class="account-row">
      <div><strong>${user.isDemo ? 'admin' : 'Гостевой профиль'}</strong>
      <small>${user.isDemo ? 'Своя копия демопрофиля в этом браузере' : 'Настройки и история сохраняются в этом браузере'}</small></div>
      <button class="secondary" type="button" id="banka-account-action" ${user.isDemo ? '' : 'aria-controls="banka-login" aria-expanded="false"'}>${ic(user.isDemo ? 'logout' : 'user',15)}${user.isDemo ? 'Выйти' : 'Демовход'}</button>
    </div>${user.isDemo ? '' : login}
    <form id="banka-preferences" class="modal-part profile-form">
      <strong>Мои предпочтения</strong>
      <div class="form-grid">
        <label class="form-field"><span>Игровая платформа</span><select name="platform"><option value="">Любая</option>${platforms.map(p => `<option value="${esc(p)}" ${profile.platform === p ? 'selected' : ''}>${esc(p === 'PC' ? 'ПК (Windows)' : p)}</option>`).join('')}</select></label>
        <label class="form-field"><span>Сейчас играю</span><select name="playing"><option value="">Не выбрано</option>${[...titles].sort((a,b)=>a[1].localeCompare(b[1],'ru')).map(([id,title])=>`<option value="${esc(id)}" ${id===profile.playing?'selected':''}>${esc(title)}</option>`).join('')}</select></label>
        ${numeric('players','Количество игроков',1,256,'Любое')}
        ${numeric('budget','Бюджет, до ₽',0,1000000,'Без ограничения')}
        ${numeric('hours','Прохождение, до часов',1,5000,'Любая длительность')}
        <label class="form-field full"><span>Характеристики ПК</span><input name="hardware" maxlength="240" placeholder="Например, Ryzen 5 3600, GTX 1660, 16 ГБ" value="${esc(profile.hardware)}"></label>
      </div>
      <h3 id="banka-genres-label">Любимые жанры</h3>
      <div role="group" aria-labelledby="banka-genres-label" class="checks">${chips('genres',genres.map(g=>[g,g]),profile.genres)}</div>
      <details class="modal-part"><summary>Уже пройденные игры (<span id="banka-played-count">${profile.played.length}</span>)</summary>
        <p class="sub">Эти игры пропустим в новых подборках.</p>
        <div class="checks" role="group" aria-label="Пройденные игры">${chips('played',[...titles],profile.played)}</div>
      </details>
      <div class="actions"><button type="submit" class="primary">${ic('check',16)} Сохранить настройки</button></div>
    </form>
    <p role="alert" class="sub" id="banka-profile-error" hidden></p>
  </div>`, 'Профиль игрока');
  const dialog = document.getElementById('modal');
  const error = dialog.querySelector('#banka-profile-error');
  const account = dialog.querySelector('#banka-account-action');
  const loginForm = dialog.querySelector('#banka-login');
  const form = dialog.querySelector('#banka-preferences');
  const buttons = [...dialog.querySelectorAll('button[type="submit"], #banka-account-action')];
  let busy = false;

  async function submit(action, success) {
    if (busy) return;
    busy = true;
    buttons.forEach(button => {button.disabled = true;});
    error.hidden = true;
    try {
      Object.assign(state, await action());
      if (form.isConnected && dialog.open) closeModal();
      refresh();
      toast(success);
    } catch (e) {
      error.textContent = e.message || 'Не удалось сохранить изменения. Попробуй ещё раз.';
      error.hidden = false;
      toast(error.textContent);
    } finally {
      busy = false;
      buttons.forEach(button => {button.disabled = false;});
    }
  }
  account.addEventListener('click', () => {
    if (user.isDemo) {
      void submit(() => api('logout','POST'), 'Гостевой профиль восстановлен');
      return;
    }
    loginForm.hidden = !loginForm.hidden;
    account.setAttribute('aria-expanded', String(!loginForm.hidden));
    if (!loginForm.hidden) loginForm.elements.username.focus();
  });
  loginForm?.addEventListener('submit', event => {
    event.preventDefault();
    event.stopPropagation();
    const credentials = Object.fromEntries(new FormData(loginForm));
    void submit(() => api('login','POST',credentials), 'Демопрофиль открыт');
  });
  form.addEventListener('change', () => {
    dialog.querySelector('#banka-played-count').textContent = String(form.querySelectorAll('input[name="played"]:checked').length);
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    event.stopPropagation();
    const fields = new FormData(form);
    const number = name => fields.get(name) === '' ? null : Number(fields.get(name));
    const changes = {
      playing: fields.get('playing'), platform: fields.get('platform'), genres: fields.getAll('genres'), played: fields.getAll('played'),
      players: number('players'), budget: number('budget'), hours: number('hours'), hardware: fields.get('hardware').trim()
    };
    void submit(() => api('profile','PATCH',changes), 'Предпочтения сохранены');
  });
}
