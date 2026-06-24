const form = document.getElementById('task-form');
const taskListElement = document.getElementById('task-list');
const emptyMessage = document.getElementById('empty-message');
const STORAGE_KEY = 'todo-reminder-tasks';
let tasks = [];
let reminderTimers = new Map();

function requestNotificationPermission() {
  if (!('Notification' in window)) {
    console.warn('Notifications are not supported in this browser.');
    return;
  }

  if (Notification.permission === 'default') {
    Notification.requestPermission().then(permission => {
      if (permission !== 'granted') {
        console.warn('Notification permission denied.');
      }
    });
  }
}

function loadTasks() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) {
    try {
      tasks = JSON.parse(stored);
    } catch {
      tasks = [];
    }
  }
}

function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function formatDate(dateString, timeString) {
  const date = new Date(`${dateString}T${timeString}`);
  return date.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatRelative(dateValue) {
  const now = Date.now();
  const difference = dateValue - now;
  if (difference <= 0) {
    return 'Deadline passed';
  }
  const hours = Math.floor(difference / 3600000);
  const minutes = Math.round((difference % 3600000) / 60000);
  return `${hours}h ${minutes}m remaining`;
}

function createTaskCard(task) {
  const card = document.createElement('article');
  card.className = 'task-card';
  card.dataset.id = task.id;

  const title = document.createElement('h3');
  title.textContent = task.title;

  const meta = document.createElement('div');
  meta.className = 'task-meta';
  const dueSpan = document.createElement('span');
  dueSpan.textContent = `Due: ${formatDate(task.date, task.time)}`;
  const remainingSpan = document.createElement('span');
  remainingSpan.textContent = formatRelative(new Date(task.dueAt).getTime());
  meta.append(dueSpan, remainingSpan);

  const notes = document.createElement('p');
  notes.textContent = task.notes || 'No additional notes.';

  const removeButton = document.createElement('button');
  removeButton.type = 'button';
  removeButton.textContent = 'Delete task';
  removeButton.addEventListener('click', () => removeTask(task.id));

  card.append(title, meta, notes, removeButton);
  return card;
}

function renderTasks() {
  taskListElement.innerHTML = '';
  if (tasks.length === 0) {
    emptyMessage.style.display = 'block';
    return;
  }
  emptyMessage.style.display = 'none';
  tasks.sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
  tasks.forEach(task => {
    taskListElement.appendChild(createTaskCard(task));
  });
}

function notify(title, body) {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body, silent: false });
  } else {
    alert(`${title}\n\n${body}`);
  }
}

function scheduleReminder(task) {
  if (reminderTimers.has(task.id)) {
    clearTimeout(reminderTimers.get(task.id));
  }

  const now = Date.now();
  const reminderTime = new Date(task.reminderAt).getTime();
  const timeUntilReminder = reminderTime - now;

  if (task.reminderSent) return;

  if (timeUntilReminder <= 0) {
    sendReminder(task);
    return;
  }

  const timer = setTimeout(() => sendReminder(task), Math.min(timeUntilReminder, 2147483647));
  reminderTimers.set(task.id, timer);
}

function sendReminder(task) {
  if (task.reminderSent) return;
  const title = 'Task Reminder';
  const body = `${task.title} is due at ${formatDate(task.date, task.time)}.`;
  notify(title, body);
  task.reminderSent = true;
  saveTasks();
  renderTasks();
}

function removeTask(taskId) {
  tasks = tasks.filter(task => task.id !== taskId);
  if (reminderTimers.has(taskId)) {
    clearTimeout(reminderTimers.get(taskId));
    reminderTimers.delete(taskId);
  }
  saveTasks();
  renderTasks();
}

function scheduleAllReminders() {
  tasks.forEach(task => scheduleReminder(task));
}

function cleanOldTasks() {
  const now = Date.now();
  const active = tasks.filter(task => new Date(task.dueAt).getTime() + 1000 * 60 * 60 * 24 > now);
  if (active.length !== tasks.length) {
    tasks = active;
    saveTasks();
    renderTasks();
  }
}

function handleSubmit(event) {
  event.preventDefault();

  const title = document.getElementById('task-title').value.trim();
  const date = document.getElementById('task-date').value;
  const time = document.getElementById('task-time').value;
  const notes = document.getElementById('task-notes').value.trim();

  if (!title || !date || !time) {
    return;
  }

  const dueAt = new Date(`${date}T${time}`);
  if (isNaN(dueAt.getTime())) {
    alert('Please enter a valid date and time.');
    return;
  }

  const reminderAt = new Date(dueAt.getTime() - 1000 * 60 * 60 * 2);

  const task = {
    id: crypto.randomUUID(),
    title,
    date,
    time,
    notes,
    dueAt: dueAt.toISOString(),
    reminderAt: reminderAt.toISOString(),
    reminderSent: false
  };

  tasks.push(task);
  saveTasks();
  renderTasks();
  scheduleReminder(task);
  form.reset();
}

form.addEventListener('submit', handleSubmit);

window.addEventListener('load', () => {
  requestNotificationPermission();
  loadTasks();
  cleanOldTasks();
  renderTasks();
  scheduleAllReminders();
  setInterval(scheduleAllReminders, 60 * 1000);
});
