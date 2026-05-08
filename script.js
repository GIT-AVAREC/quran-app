const API_BASE = 'https://api.alquran.cloud/v1';
let currentSurah = null;
let audioTimings = [];
let currentReciter = 'ar.alafasy';
let bookmarks = JSON.parse(localStorage.getItem('quran-bookmarks') || '[]');

// DOM
const surahList = document.getElementById('surah-list');
const sidebar = document.getElementById('sidebar');
const menuBtn = document.getElementById('menu-toggle');
const ayahsContainer = document.getElementById('ayahs-container');
const surahHeader = document.getElementById('surah-header');
const surahName = document.getElementById('surah-name');
const surahInfo = document.getElementById('surah-info');
const audioPlayer = document.getElementById('audio-player');
const audio = document.getElementById('audio');
const playBtn = document.getElementById('play-btn');
const seekBar = document.getElementById('seek-bar');
const currentTimeSpan = document.getElementById('current-time');
const durationSpan = document.getElementById('duration');
const reciterSelect = document.getElementById('reciter-select');
const searchModal = document.getElementById('search-modal');
const searchInput = document.getElementById('search-input');
const searchResults = document.getElementById('search-results');
const themeToggle = document.getElementById('theme-toggle');
const bookmarksToggle = document.getElementById('bookmarks-toggle');

// ========== РОУТИНГ ==========
function getHashParams() {
  const hash = window.location.hash.slice(1); // убираем #
  if (hash.startsWith('/surah/')) {
    const surahNumber = parseInt(hash.split('/')[2]);
    return { route: 'surah', number: surahNumber };
  }
  return { route: 'home' };
}

function navigateToSurah(number) {
  window.location.hash = `/surah/${number}`;
}

// При изменении хэша
window.addEventListener('hashchange', handleRouting);
// Первый запуск
window.addEventListener('DOMContentLoaded', handleRouting);

async function handleRouting() {
  const { route, number } = getHashParams();
  if (route === 'surah' && number) {
    await loadSurah(number);
  } else {
    // Главная страница – можно оставить заглушку или открыть первую суру
    surahHeader.classList.add('hidden');
    ayahsContainer.innerHTML = '<p style="text-align:center;margin-top:50px;">Выберите суру из списка</p>';
    audioPlayer.classList.add('hidden');
  }
}

// ========== Инициализация ==========
async function init() {
  const res = await fetch(`${API_BASE}/surah`);
  const data = await res.json();
  renderSurahList(data.data);

  // обработчики
  menuBtn.addEventListener('click', () => sidebar.classList.toggle('open'));
  document.getElementById('search-toggle').addEventListener('click', openSearch);
  document.getElementById('search-close').addEventListener('click', () => searchModal.classList.add('hidden'));
  playBtn.addEventListener('click', togglePlay);
  seekBar.addEventListener('input', (e) => audio.currentTime = e.target.value);
  audio.addEventListener('timeupdate', updateTime);
  audio.addEventListener('loadedmetadata', () => {
    seekBar.max = audio.duration;
    durationSpan.textContent = formatTime(audio.duration);
  });
  audio.addEventListener('ended', () => {
    if (currentSurah && audioTimings.length) {
      const currentAyahNum = parseInt(audio.src.match(/(\d+)\.mp3/)?.[1]) || 0;
      const next = audioTimings.find(t => t.number > currentAyahNum);
      if (next) {
        audio.src = next.audio;
        audio.play();
        highlightAyah(next.number);
      }
    }
  });
  reciterSelect.addEventListener('change', (e) => {
    currentReciter = e.target.value;
    if (currentSurah) loadSurah(currentSurah);
  });
  themeToggle.addEventListener('click', toggleTheme);
  bookmarksToggle.addEventListener('click', openBookmarks);
  document.getElementById('surah-filter').addEventListener('input', filterSurahList);

  // применить тему
  if (localStorage.getItem('theme') === 'dark') document.body.classList.add('dark');

  // роутинг (если хэш уже есть)
  handleRouting();
}

// ========== Работа с сурами ==========
async function loadSurah(number) {
  currentSurah = number;
  navigateToSurah(number); // синхронизируем URL, если вызвана из другого места

  const [arabicRes, transRes, audioRes] = await Promise.all([
    fetch(`${API_BASE}/surah/${number}`),
    fetch(`${API_BASE}/surah/${number}/ru.kuliev`),
    fetch(`${API_BASE}/surah/${number}/${currentReciter}?timings=true`)
  ]);
  const arabicData = await arabicRes.json();
  const transData = await transRes.json();
  const audioData = await audioRes.json();

  renderSurah(arabicData.data, transData.data, audioData.data);

  // Настройка аудио
  audio.src = audioData.data.ayahs[0].audio;
  audioPlayer.classList.remove('hidden');
  audioTimings = audioData.data.ayahs.map(ayah => ({
    number: ayah.number,
    audio: ayah.audio,
    duration: ayah.duration
  }));

  // Подсветка активной суры в списке
  document.querySelectorAll('#surah-list li').forEach(li => li.classList.remove('active'));
  document.querySelector(`#surah-list li[data-number="${number}"]`)?.classList.add('active');
}

function renderSurah(arabic, translation, audioInfo) {
  surahHeader.classList.remove('hidden');
  surahName.innerHTML = `${arabic.englishName} <span class="surah-name-arabic">(${arabic.name})</span>`;
  surahInfo.textContent = `${arabic.revelationType} · ${arabic.numberOfAyahs} аятов`;

  ayahsContainer.innerHTML = '';
  arabic.ayahs.forEach((ayah, idx) => {
    const transAyah = translation.ayahs[idx];
    const div = document.createElement('div');
    div.className = 'ayah';
    div.id = `ayah-${ayah.number}`;
    div.innerHTML = `
      <span class="ayah-number">${ayah.number}</span>
      <span class="arabic-text">${ayah.text}</span>
      <div class="translation">${transAyah.text}</div>
    `;
    div.addEventListener('click', () => playFromAyah(ayah.number));
    ayahsContainer.appendChild(div);
  });
}

// ========== Аудио ==========
function playFromAyah(ayahNumber) {
  const timing = audioTimings.find(t => t.number === ayahNumber);
  if (timing && timing.audio) {
    audio.src = timing.audio;
    audio.currentTime = 0;
    audio.play();
    highlightAyah(ayahNumber);
  }
}

function togglePlay() {
  if (audio.paused) audio.play();
  else audio.pause();
}

function updateTime() {
  seekBar.value = audio.currentTime;
  currentTimeSpan.textContent = formatTime(audio.currentTime);
}

function highlightAyah(number) {
  document.querySelectorAll('.ayah').forEach(el => el.classList.remove('active'));
  document.getElementById(`ayah-${number}`)?.classList.add('active');
}

function formatTime(sec) {
  const min = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${min}:${s.toString().padStart(2,'0')}`;
}

// ========== Поиск ==========
function openSearch() {
  searchModal.classList.remove('hidden');
  searchInput.value = '';
  searchResults.innerHTML = '';
  searchInput.focus();
}

searchInput.addEventListener('input', async () => {
  const query = searchInput.value.trim();
  if (!query) { searchResults.innerHTML = ''; return; }
  try {
    const res = await fetch(`${API_BASE}/search/${query}/all/ru.kuliev`);
    const data = await res.json();
    if (data.data.matches.length) {
      searchResults.innerHTML = data.data.matches.slice(0, 20).map(m => `
        <div class="ayah" onclick="navigateToSurah(${m.surah.number}); searchModal.classList.add('hidden');">
          <strong>${m.surah.englishName} ${m.ayah.number}</strong>
          <p>${m.ayah.text}</p>
          <div class="translation">${m.translation.text}</div>
        </div>
      `).join('');
    } else {
      searchResults.innerHTML = '<p>Ничего не найдено</p>';
    }
  } catch (err) { searchResults.innerHTML = '<p>Ошибка поиска</p>'; }
});

// ========== Закладки ==========
function openBookmarks() {
  if (bookmarks.length === 0) {
    alert('Нет закладок. Нажмите на номер аята, чтобы добавить.');
    return;
  }
  searchModal.classList.remove('hidden');
  searchInput.value = '';
  searchResults.innerHTML = '<h3>Ваши закладки</h3>';
  bookmarks.forEach(key => {
    const [surah, ayah] = key.split(':');
    const div = document.createElement('div');
    div.className = 'ayah';
    div.innerHTML = `<strong>Сура ${surah}, аят ${ayah}</strong>`;
    div.addEventListener('click', () => {
      navigateToSurah(parseInt(surah));
      setTimeout(() => {
        document.getElementById(`ayah-${ayah}`)?.scrollIntoView({ behavior: 'smooth' });
      }, 500);
      searchModal.classList.add('hidden');
    });
    searchResults.appendChild(div);
  });
}

// ========== Тема ==========
function toggleTheme() {
  document.body.classList.toggle('dark');
  localStorage.setItem('theme', document.body.classList.contains('dark') ? 'dark' : 'light');
}

// ========== Список сур ==========
function renderSurahList(surahs) {
  surahList.innerHTML = '';
  surahs.forEach(s => {
    const li = document.createElement('li');
    li.textContent = `${s.number}. ${s.englishName} (${s.name})`;
    li.dataset.number = s.number;
    li.addEventListener('click', () => {
      navigateToSurah(s.number);
      sidebar.classList.remove('open');
    });
    surahList.appendChild(li);
  });
}

function filterSurahList(e) {
  const term = e.target.value.toLowerCase();
  document.querySelectorAll('#surah-list li').forEach(li => {
    li.style.display = li.textContent.toLowerCase().includes(term) ? '' : 'none';
  });
}

// ========== Service Worker ==========
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js'));
}

// Запуск
init();