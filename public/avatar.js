// Аватар собирается из SVG-слоёв. Каждый слой — массив вариантов,
// аватар хранится как набор индексов: { skin: 0, face: 2, ... }.
(function () {
  const SKIN = ['#ffdbb4', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#a7e0a7', '#b8c7ff'];
  const HAIR_COLORS = ['#2b1d14', '#6b3e26', '#c98b3c', '#f2d16b', '#b5462f', '#e66fb1', '#6aa9ff', '#eeeeee'];
  const BG = ['#ffd6e0', '#ffe8a3', '#c8f7dc', '#c9e4ff', '#e3d1ff', '#ffc8a8', '#d6f5ff', '#f0f0f0'];

  const FACE = [
    { name: 'Круглое', svg: (c) => `<circle cx="50" cy="55" r="28" fill="${c}"/>` },
    { name: 'Овальное', svg: (c) => `<ellipse cx="50" cy="55" rx="24" ry="30" fill="${c}"/>` },
    { name: 'Квадратное', svg: (c) => `<rect x="22" y="27" width="56" height="56" rx="16" fill="${c}"/>` },
    { name: 'Широкое', svg: (c) => `<ellipse cx="50" cy="56" rx="31" ry="26" fill="${c}"/>` },
  ];

  const CAP = 'M21 52 Q20 22 50 22 Q80 22 79 52 Q72 34 50 34 Q28 34 21 52Z';
  const HAIR = [
    { name: 'Без волос', back: '', front: '' },
    { name: 'Короткие', back: '', front: `<path d="${CAP}"/>` },
    { name: 'Длинные', back: '<rect x="19" y="36" width="62" height="54" rx="20"/>', front: `<path d="${CAP}"/>` },
    {
      name: 'Кудри', back: '',
      front: '<circle cx="27" cy="42" r="10"/><circle cx="34" cy="31" r="10"/><circle cx="50" cy="26" r="11"/><circle cx="66" cy="31" r="10"/><circle cx="73" cy="42" r="10"/>',
    },
    { name: 'Пучок', back: '<circle cx="50" cy="18" r="11"/>', front: `<path d="${CAP}"/>` },
    { name: 'Ирокез', back: '', front: '<path d="M42 34 L44 10 L50 20 L56 8 L58 34Z"/>' },
    { name: 'Каре', back: '<rect x="20" y="32" width="60" height="40" rx="14"/>', front: '<path d="M21 50 Q20 22 50 22 Q80 22 79 50 L79 44 Q50 38 21 44Z"/>' },
  ];

  const EYES = [
    { name: 'Точки', svg: '<circle cx="40" cy="52" r="3.5" fill="#222"/><circle cx="60" cy="52" r="3.5" fill="#222"/>' },
    {
      name: 'Большие',
      svg: '<circle cx="40" cy="52" r="6.5" fill="#fff"/><circle cx="60" cy="52" r="6.5" fill="#fff"/><circle cx="41" cy="53" r="3.2" fill="#222"/><circle cx="61" cy="53" r="3.2" fill="#222"/>',
    },
    { name: 'Счастливые', svg: '<path d="M35 54 Q40 47 45 54 M55 54 Q60 47 65 54" stroke="#222" stroke-width="2.5" fill="none" stroke-linecap="round"/>' },
    { name: 'Подмигивание', svg: '<circle cx="40" cy="52" r="3.5" fill="#222"/><path d="M55 54 Q60 48 65 54" stroke="#222" stroke-width="2.5" fill="none" stroke-linecap="round"/>' },
    { name: 'Сонные', svg: '<path d="M35 53 L45 53 M55 53 L65 53" stroke="#222" stroke-width="2.5" stroke-linecap="round"/>' },
  ];

  const MOUTH = [
    { name: 'Улыбка', svg: '<path d="M41 66 Q50 74 59 66" stroke="#7a2e2e" stroke-width="2.5" fill="none" stroke-linecap="round"/>' },
    { name: 'Широкая улыбка', svg: '<path d="M38 64 Q50 80 62 64Z" fill="#7a2e2e"/>' },
    { name: 'Удивление', svg: '<ellipse cx="50" cy="68" rx="4" ry="5" fill="#7a2e2e"/>' },
    { name: 'Язык', svg: '<path d="M41 66 Q50 74 59 66" stroke="#7a2e2e" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M47 70 Q50 78 53 70Z" fill="#ff7aa2"/>' },
    { name: 'Спокойный', svg: '<path d="M43 68 L57 68" stroke="#7a2e2e" stroke-width="2.5" stroke-linecap="round"/>' },
  ];

  const ACCESSORY = [
    { name: 'Нет', svg: '' },
    { name: 'Очки', svg: '<g stroke="#222" stroke-width="2" fill="none"><circle cx="40" cy="52" r="8"/><circle cx="60" cy="52" r="8"/><path d="M48 52 L52 52"/></g>' },
    { name: 'Тёмные очки', svg: '<g fill="#222"><rect x="31" y="46" width="17" height="11" rx="4"/><rect x="52" y="46" width="17" height="11" rx="4"/><rect x="47" y="49" width="6" height="2"/></g>' },
    { name: 'Корона', svg: '<path d="M32 28 L35 10 L43 20 L50 6 L57 20 L65 10 L68 28Z" fill="#f5c518" stroke="#c99700" stroke-width="1.5"/>' },
    { name: 'Бант', svg: '<path d="M66 26 L56 18 L56 34Z M66 26 L76 18 L76 34Z" fill="#ff4f8b"/><circle cx="66" cy="26" r="3.5" fill="#d6336c"/>' },
    { name: 'Колпак', svg: '<path d="M38 28 L50 0 L62 28Z" fill="#6c5ce7"/><path d="M42 19 L58 19 M45 11 L55 11" stroke="#ffd43b" stroke-width="3"/><circle cx="50" cy="2" r="4" fill="#ffd43b"/>' },
    { name: 'Шляпа', svg: '<rect x="20" y="24" width="60" height="6" rx="3" fill="#333"/><rect x="32" y="6" width="36" height="20" rx="4" fill="#333"/><rect x="32" y="19" width="36" height="5" fill="#e03131"/>' },
  ];

  // Порядок частей в редакторе и подписи.
  const PARTS = {
    skin: { label: 'Кожа', options: SKIN.map((c, i) => ({ name: `Тон ${i + 1}`, color: c })) },
    face: { label: 'Лицо', options: FACE },
    eyes: { label: 'Глаза', options: EYES },
    mouth: { label: 'Рот', options: MOUTH },
    hair: { label: 'Причёска', options: HAIR },
    hairColor: { label: 'Цвет волос', options: HAIR_COLORS.map((c, i) => ({ name: `Цвет ${i + 1}`, color: c })) },
    accessory: { label: 'Аксессуар', options: ACCESSORY },
    bg: { label: 'Фон', options: BG.map((c, i) => ({ name: `Фон ${i + 1}`, color: c })) },
  };

  function pick(avatar, part) {
    const list = PARTS[part].options;
    const i = avatar && Number.isInteger(avatar[part]) ? avatar[part] : 0;
    return list[((i % list.length) + list.length) % list.length];
  }

  function render(avatar) {
    const hair = pick(avatar, 'hair');
    const hairColor = pick(avatar, 'hairColor').color;
    return (
      '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" class="avatar">' +
      `<circle cx="50" cy="50" r="50" fill="${pick(avatar, 'bg').color}"/>` +
      `<g fill="${hairColor}">${hair.back}</g>` +
      pick(avatar, 'face').svg(pick(avatar, 'skin').color) +
      '<circle cx="33" cy="63" r="4.5" fill="#ff8fa3" opacity=".35"/><circle cx="67" cy="63" r="4.5" fill="#ff8fa3" opacity=".35"/>' +
      pick(avatar, 'eyes').svg +
      pick(avatar, 'mouth').svg +
      `<g fill="${hairColor}">${hair.front}</g>` +
      pick(avatar, 'accessory').svg +
      '</svg>'
    );
  }

  function random() {
    const a = {};
    for (const [key, part] of Object.entries(PARTS)) a[key] = Math.floor(Math.random() * part.options.length);
    return a;
  }

  window.Avatar = { PARTS, render, random, pick };
})();
