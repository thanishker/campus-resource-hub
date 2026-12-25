'use strict';

// Only avatar choices and calendar entries need to survive a reload.
function readSession(key, fallback) {
  try {
    return JSON.parse(sessionStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function saveSession(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const twoDigits = number => String(number).padStart(2, '0');

// Avatar studio
const avatar = {};
const savedAvatar = readSession('hub.avatar', {});
const tones = ['#f6ccae', '#c98f70', '#ffebdc', '#dfae79', '#9f6148', '#694238'];
const choices = { hair: 8, expression: 6, skin: tones.length, outfit: 5 };

document.querySelectorAll('[data-feature]').forEach(row => {
  const feature = row.dataset.feature;
  const count = choices[feature];
  const [previous, next] = row.querySelectorAll('button');
  const output = row.querySelector('output');

  function showChoice(index) {
    // Wrap from the last option back to the first, and vice versa.
    const current = (index + count) % count;
    avatar[feature] = current;
    document.body.dataset[feature] = current;
    if (feature === 'skin') document.body.style.setProperty('--skin', tones[current]);
    output.textContent = twoDigits(current + 1) + ' / ' + twoDigits(count);
  }

  const saved = savedAvatar[feature];
  const validChoice = Number.isInteger(saved) && saved >= 0 && saved < count;
  showChoice(validChoice ? saved : 0);
  previous.onclick = () => showChoice(avatar[feature] - 1);
  next.onclick = () => showChoice(avatar[feature] + 1);
});

// This pass is a preview. It never authenticates with the university.
const studentId = document.querySelector('#student-id');
const hint = document.querySelector('#id-hint');
const defaultHint = hint.textContent;

studentId.oninput = () => {
  studentId.removeAttribute('aria-invalid');
  hint.textContent = defaultHint;
};

document.querySelector('#login-form').onsubmit = event => {
  event.preventDefault();
  const id = studentId.value.trim();
  const student = /^AP(24|25|26)\d{9}$/i.exec(id);
  const email = /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@srmap\.edu\.in$/i.test(id);

  if (!student && !email) {
    studentId.setAttribute('aria-invalid', 'true');
    hint.textContent = 'Try the demo ID AP26000000000 or a sample @srmap.edu.in email.';
    studentId.focus();
    return;
  }

  document.querySelector('.pass dt').textContent = student ? 'Student ID' : 'Student email';
  document.querySelector('#pass-id').textContent = student ? id.toUpperCase() : id;
  document.querySelector('#batch').textContent = student ? '20' + student[1] : '—';
  saveSession('hub.avatar', avatar);
  location.hash = 'welcome';
};

// Both the arrows and the map use the actual distance between storefronts.
const street = document.querySelector('.stores');
const shops = [...street.querySelectorAll('.shop')];
const map = document.querySelector('details');
const walker = document.querySelector('.walker');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function shopSpacing() {
  return shops[1].offsetLeft - shops[0].offsetLeft;
}

function goToShop(index) {
  map.open = false;
  shops[index].focus({ preventScroll: true });
  markStop(index);
  const gap = shopSpacing();
  street.scrollTo({ left: gap * index, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
}

document.querySelectorAll('.street-controls > button').forEach((button, i) => {
  button.onclick = () => {
    const gap = shopSpacing();
    street.scrollBy({ left: i ? gap : -gap, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  };
});

const pebbles = document.querySelector('.pebbles');
const stops = map.querySelectorAll('button');

function markStop(index) {
  for (const button of pebbles.children) button.removeAttribute('aria-current');
  pebbles.children[index].setAttribute('aria-current', 'true');
}

stops.forEach((button, index) => {
  const pebble = document.createElement('button');
  pebble.setAttribute('aria-label', 'Go to ' + button.textContent);
  pebbles.append(pebble);
  button.onclick = () => goToShop(index);
  pebble.onclick = () => goToShop(index);
  shops[index].onfocus = () => markStop(index);
});
markStop(0);

document.addEventListener('click', event => {
  if (!map.contains(event.target)) map.open = false;
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && map.open) {
    map.open = false;
    map.querySelector('summary').focus();
  }
});

// The walker stays on the path while the storefronts scroll behind it.
let stepTimer;
let entryTimer;
let destination;

function takeSteps(facingLeft, duration) {
  walker.classList.toggle('left', facingLeft);
  walker.classList.add('walking');
  clearTimeout(stepTimer);
  stepTimer = setTimeout(() => walker.classList.remove('walking'), duration);
}

function walkTo(clientX) {
  const path = street.getBoundingClientRect();
  const avatar = walker.getBoundingClientRect();
  const edge = avatar.width / 2 + 4;
  const pointerX = clientX - path.left;
  const x = Math.max(edge, Math.min(pointerX, path.width - edge));
  const distance = path.left + x - (avatar.left + avatar.width / 2);
  const duration = Math.min(920, 180 + Math.abs(distance) * 1.8);

  walker.style.setProperty('--travel', duration + 'ms');
  walker.style.setProperty('--position', (x / path.width) * 100 + '%');
  if (Math.abs(distance) > 2) takeSteps(distance < 0, duration);
  return duration;
}

street.onpointermove = event => {
  if (event.pointerType === 'mouse' && !destination && !reducedMotion.matches) {
    walkTo(event.clientX);
  }
};

// A swipe scrolls the shops natively. Only a completed tap moves the avatar.
street.onclick = event => {
  if (event.target === street && !destination && !reducedMotion.matches) {
    walkTo(event.clientX);
  }
};

let previousScroll = 0;
street.onscroll = () => {
  const current = street.scrollLeft;
  if (!destination && !reducedMotion.matches && current !== previousScroll) {
    takeSteps(current < previousScroll, 180);
  }
  const focused = shops.indexOf(document.activeElement);
  const active = shops[focused]?.getBoundingClientRect();
  if (!active || active.right < 0 || active.left > street.clientWidth) {
    const limit = street.scrollWidth - street.clientWidth;
    if (limit > 0) {
      const lastStop = shops.length - 1;
      const nearest = Math.round(current / limit * lastStop);
      markStop(Math.max(0, Math.min(nearest, lastStop)));
    }
  }
  previousScroll = current;
};

shops.forEach(shop => {
  shop.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (shop.target === '_blank') {
      const notice = document.querySelector('#notice');
      notice.textContent = 'Opening Central Library in a new tab…';
      setTimeout(() => notice.textContent = '', 3000);
      return;
    }
    if (reducedMotion.matches) return;
    event.preventDefault();
    if (destination) return;

    destination = shop;
    shop.classList.add('entering');
    const building = shop.getBoundingClientRect();
    // The door sits 70% of the way across the storefront illustration.
    const travel = walkTo(building.left + building.width * 0.7);
    entryTimer = setTimeout(() => {
      if (location.hash === '#street') location.hash = shop.hash;
    }, travel + 80);
  };
});

window.addEventListener('hashchange', () => {
  clearTimeout(entryTimer);
  clearTimeout(stepTimer);
  destination?.classList.remove('entering');
  destination = null;
  walker.classList.remove('walking');
  map.open = false;
  modal.close();
  window.scrollTo(0, 0);
});

// Each room uses the same dialog, with a different template from index.html.
const modal = document.querySelector('dialog');
const detail = document.querySelector('#detail');

function showCard(template, title) {
  const content = document.getElementById(template).content.cloneNode(true);
  const heading = content.querySelector('h2');
  heading.id = 'detail-title';
  if (title) heading.textContent = title;
  modal.className = ['hours', 'stock'].includes(template) ? 'medical' : template;
  detail.replaceChildren(content);
  modal.showModal();
  modal.scrollTop = 0;
}

modal.onclick = event => {
  if (event.target === modal) modal.close();
};

// Resource books
const books = [
  {
    title: 'CAP Outpass', topic: 'Campus permissions',
    description: 'Use the campus outpass service to check what information you need before submitting a leave request.',
    link: 'https://cap.srmap.edu.in/', action: 'Open CAP'
  },
  {
    title: 'SRM-AP Helpdesk', topic: 'Technical support',
    description: 'Get help with campus accounts, Wi-Fi, and access to university systems.',
    link: 'https://helpdesk.srmap.edu.in/', action: 'Open Helpdesk'
  },
  {
    title: 'Central Library', topic: 'Library services',
    description: 'Find reading resources, research support and information about the university library.',
    link: 'https://www.srmap.edu.in/life-at-srmap/library/', action: 'Open Library'
  },
  {
    title: 'Study Materials', topic: 'Course reading',
    description: 'Start with your course page for lecture notes, recommended reading and practice material.',
    link: 'https://www.srmap.edu.in/students/', action: 'Student Portal'
  },
  {
    title: 'Web Dev Basics', topic: 'Skills starter',
    description: 'Explore the building blocks of the web. Use HTML for structure, CSS for layout, and JavaScript for behavior.',
    link: 'https://developer.mozilla.org/en-US/docs/Learn_web_development', action: 'Start learning'
  },
  {
    title: 'Student Handbook', topic: 'Campus essentials',
    description: 'Look up student policies, campus procedures and where to get support.',
    link: 'https://www.srmap.edu.in/students/', action: 'Find handbooks'
  }
];

document.querySelectorAll('.shelf button').forEach((button, index) => {
  const book = books[index];
  button.onclick = () => {
    showCard('spread', book.title);
    detail.querySelector('b').textContent = book.topic;
    detail.querySelector('small').textContent = 'Campus volume / ' + twoDigits(index + 1);
    detail.querySelector('.description').textContent = book.description;
    const link = detail.querySelector('a');
    link.href = book.link;
    link.textContent = book.action + ' ↗';
  };
});

// Events postroom
const tickets = [
  ['Campus listings', 'Browse campus announcements and check the organiser’s official listing for dates, registration and venue.'],
  ['Build together', 'Find team-based challenges and look for the official problem statements, eligibility and submission deadlines.'],
  ['Hands-on practice', 'Explore sessions led by campus teams. Confirm whether you need to register or bring equipment.'],
  ['Student communities', 'Discover club showcases, performances and activities. Check the organising club for schedules.'],
  ['Plan ahead', 'Review current calls for entries and registration cutoffs in the official event listing.'],
  ['Save the date', 'Check the university calendar to confirm dates before making plans.']
];

document.querySelectorAll('.postroom button').forEach((button, index) => {
  button.onclick = () => {
    const [subtitle, description] = tickets[index];
    showCard('ticket', button.textContent);
    detail.querySelector('b').textContent = subtitle;
    detail.querySelector('.description').textContent = description;
    detail.querySelector('aside small').textContent = 'No. ' + twoDigits(index + 1);
    const add = detail.querySelector('.plan-event');
    if (button.hasAttribute('data-calendar')) {
      add.remove();
      showPlanner();
    } else {
      add.onclick = () => {
        add.remove();
        showPlanner();
        detail.querySelector('[name="title"]').focus();
      };
    }
  };
});

const savedEvents = readSession('hub.events', []);
const events = Array.isArray(savedEvents) ? savedEvents.filter(event =>
  typeof event?.title === 'string' && typeof event.when === 'string' &&
  typeof event.venue === 'string' && Number.isFinite(Date.parse(event.when))
) : [];

function showPlanner() {
  const template = document.querySelector('#calendar');
  detail.append(template.content.cloneNode(true));
  const form = detail.querySelector('form');
  const list = detail.querySelector('ul');
  const message = detail.querySelector('[role="status"]');

  function render() {
    list.replaceChildren();
    events.sort((a, b) => a.when.localeCompare(b.when));
    events.forEach((event, index) => {
      const item = document.createElement('li');
      const date = new Date(event.when).toLocaleString();
      item.textContent = [event.title, date, event.venue].join(' · ');

      const remove = document.createElement('button');
      remove.textContent = 'Remove';
      remove.onclick = () => {
        events.splice(index, 1);
        updateCalendar();
      };
      item.append(remove);
      list.append(item);
    });
  }

  function updateCalendar() {
    message.textContent = saveSession('hub.events', events)
      ? 'Saved for this tab only.' : 'Changes will be lost when you reload.';
    render();
  }

  form.onsubmit = event => {
    event.preventDefault();
    const entry = Object.fromEntries(new FormData(form));
    entry.title = entry.title.trim();
    entry.venue = entry.venue.trim();
    if (!entry.title || !entry.venue || !Number.isFinite(Date.parse(entry.when))) {
      message.textContent = 'Add an event name, a valid date and time, and a venue.';
      return;
    }
    events.push(entry);
    form.reset();
    updateCalendar();
  };
  render();
}

// Learning café
const recipes = [
  ['Lab espresso', 'Find a lab aligned with your interests, then reach out to the lab coordinator about student projects.'],
  ['Club matcha', 'Browse student clubs, attend an open meeting, and ask how to join.'],
  ['Workshop croissant', 'Pick a workshop, check prerequisites and reserve a place if registration is required.'],
  ['Internship cupcake', 'Prepare a short résumé and review eligibility through your placement or career team.'],
  ['Lecture tea', 'Look for open talks, confirm the venue, and bring a question for the speaker.']
];

document.querySelectorAll('.counter button').forEach((button, index) => {
  button.onclick = () => {
    const [treat, description] = recipes[index];
    showCard('recipe', button.textContent.trim());
    detail.querySelector('b').textContent = treat;
    detail.querySelector('.description').textContent = description;
    detail.querySelector('small').textContent = 'Campus learning menu / ' + twoDigits(index + 1);
  };
});

// University offices
const directory = [
  {
    title: 'Medical & Emergency (24/7)',
    contacts: [
      ['Health Centre & Ambulance', '0863-2343052'],
      ['Email', 'healthcentre@srmap.edu.in']
    ]
  },
  {
    title: 'Campus Security & Fire Safety (24/7)',
    contacts: [
      ['Security Control Room', '0863-2343077']
    ],
    link: 'https://www.srmap.edu.in/about-us/contact-us/', action: 'University directory'
  },
  {
    title: 'Maintenance & Campus Support',
    description: 'For repairs and facilities support, contact the university maintenance office.',
    link: 'https://www.srmap.edu.in/about-us/contact-us/', action: 'University directory'
  },
  {
    title: 'IT Knowledge Management',
    description: 'Campus accounts, Wi-Fi and technical help.',
    contacts: [['ITKM', 'director.itkm@srmap.edu.in']],
    link: 'https://helpdesk.srmap.edu.in/', action: 'Contact the IT helpdesk'
  },
  {
    title: 'Admissions',
    description: 'Application, enrolment and admissions guidance.',
    contacts: [['Admissions office', 'admissions@srmap.edu.in', '+91-863-2343000']],
    link: 'https://www.srmap.edu.in/', action: 'University website'
  },
  {
    title: 'Faculty',
    description: 'Find your department, instructors or academic advisor.',
    note: 'Check your department page for office hours and contact details.',
    link: 'https://www.srmap.edu.in/seas/computer-science-and-engineering/faculty/', action: 'CSE faculty'
  },
  {
    title: 'Hostels',
    description: 'Residence support and accommodation queries.',
    note: 'Contact your residence office or hostel warden.'
  },
  {
    title: 'About the Hub',
    description: 'One place to find student resources and services.',
    note: 'Return to the street to explore all six stops.',
    link: '#street', action: 'Campus Promenade'
  }
];

const tabs = document.querySelectorAll('.directory nav button');
const entries = document.querySelector('#entries');

function addContact(name, values) {
  const group = document.createElement('dl');
  const label = document.createElement('dt');
  label.textContent = name;
  group.append(label);

  for (const value of values) {
    const row = document.createElement('dd');
    const link = document.createElement('a');
    link.href = value.includes('@') ? 'mailto:' + value : 'tel:' + value.replaceAll('-', '');
    link.textContent = value;

    const copy = document.createElement('button');
    copy.textContent = 'Copy';
    copy.setAttribute('aria-label', 'Copy ' + value);
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(value);
        copy.textContent = 'Copied';
      } catch {
        window.getSelection().selectAllChildren(link);
        copy.textContent = 'Selected';
      }
      setTimeout(() => copy.textContent = 'Copy', 1800);
    };

    row.append(link, copy);
    group.append(row);
  }
  entries.append(group);
}

function openPage(index) {
  const page = directory[index];
  tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', i === index));
  document.querySelector('#page-number').textContent = twoDigits(index + 1) + ' / ' + twoDigits(tabs.length);

  const title = document.createElement('h3');
  title.textContent = page.title;
  entries.replaceChildren(title);

  if (page.description) {
    const intro = document.createElement('p');
    const text = document.createElement('b');
    text.textContent = page.description;
    intro.append(text);
    entries.append(intro);
  }
  if (page.note) {
    const note = document.createElement('p');
    note.textContent = page.note;
    entries.append(note);
  }
  for (const [name, ...values] of page.contacts || []) addContact(name, values);

  if (page.link) {
    const link = document.createElement('a');
    link.href = page.link;
    link.textContent = page.action + ' ↗';
    entries.append(link);
  }
}

tabs.forEach((button, index) => button.onclick = () => openPage(index));
openPage(0);

// Clinic
document.querySelector('.doctor').onclick = () => showCard('hours');

const samples = [
  ['Paracetamol', 16], ['ORS', 24], ['Cetirizine', 0],
  ['Bandage Roll', 8], ['Antiseptic Cream', 3]
];

document.querySelector('#search').onsubmit = event => {
  event.preventDefault();
  const input = document.querySelector('#medicine');
  const query = input.value.trim().toLowerCase();
  const matches = samples.filter(([name]) => name.toLowerCase().includes(query));
  input.value = '';

  showCard('stock');
  const stock = detail.querySelector('.stock');
  for (const [name, count] of matches) {
    const item = document.createElement('li');
    const quantity = document.createElement('b');
    quantity.textContent = count;
    item.append(name, quantity);
    stock.append(item);
  }
  if (!matches.length) stock.textContent = 'No matching demo items';
};
