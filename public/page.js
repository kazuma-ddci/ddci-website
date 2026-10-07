const menu = document.querySelector('.menu'), nav = document.getElementById('nav');
function setMenuOpen(open, restoreFocus = false) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.textContent = open ? '閉じる' : 'MENU';
  if (restoreFocus) menu.focus();
}
menu.addEventListener('click', () => setMenuOpen(!nav.classList.contains('open')));
nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenuOpen(false)));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    event.preventDefault();
    setMenuOpen(false, true);
  }
});
document.addEventListener('click', event => {
  if (!nav.contains(event.target) && !menu.contains(event.target)) setMenuOpen(false);
});
const year=document.getElementById('year');if(year)year.textContent=new Date().getFullYear();
