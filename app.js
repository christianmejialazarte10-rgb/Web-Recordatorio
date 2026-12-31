import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDTKvxjtba8l6GPkgaDUZZimx0zp9LDZjM",
  authDomain: "notas-day.firebaseapp.com",
  projectId: "notas-day",
  storageBucket: "notas-day.firebasestorage.app",
  messagingSenderId: "536279998666",
  appId: "1:536279998666:web:8fc481b4171bed26e65433",
  measurementId: "G-5LQPSB0RGW",
};

const OWNER_EMAIL = "christianmejialazarte10@gmail.com";
const LEGACY_COLLECTION = "reminders";
const MIGRATION_KEY_PREFIX = "migrated_legacy_v1_";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });

// UI
const authScreen = document.getElementById("auth-screen");
const appContent = document.getElementById("app-content");
const userArea = document.getElementById("user-area");
const userEmailEl = document.getElementById("user-email");
const loginBtn = document.getElementById("login-btn");
const logoutBtn = document.getElementById("logout-btn");
const authMessage = document.getElementById("auth-message");

const form = document.getElementById("reminder-form");
const titleInput = document.getElementById("title-input");
const datetimeInput = document.getElementById("datetime-input");
const submitBtn = document.getElementById("submit-btn");
const listEl = document.getElementById("reminders-list");
const counterEl = document.getElementById("counter");
const filterButtons = document.querySelectorAll(".filter-btn");

const confirmOverlay = document.getElementById("confirm-overlay");
const confirmTitle = document.getElementById("confirm-title");
const confirmMessage = document.getElementById("confirm-message");
const confirmYesBtn = document.getElementById("confirm-yes");
const confirmNoBtn = document.getElementById("confirm-no");

let currentUser = null;
let reminders = [];
let currentFilter = "pendiente";
let editingId = null;
let unsubscribeReminders = null;
let migrationInFlight = false;
let confirmAction = null;
let lastFocusedElement = null;

function getCurrentLocalDateTime() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function setDefaultDateTime() {
  datetimeInput.value = getCurrentLocalDateTime();
}

function formatDateTime(isoString) {
  if (!isoString) return "Sin fecha";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString("es-BO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function escapeHTML(text) {
  const div = document.createElement("div");
  div.textContent = text ?? "";
  return div.innerHTML;
}

function setAuthMessage(text, isError = false) {
  authMessage.textContent = text || "";
  authMessage.classList.toggle("error", Boolean(isError));
}

function resetFormMode() {
  editingId = null;
  titleInput.value = "";
  submitBtn.textContent = "Añadir";
  setDefaultDateTime();
}

function closeConfirm(restoreFocus = true) {
  confirmOverlay.classList.add("hidden");
  confirmAction = null;
  if (restoreFocus && lastFocusedElement && document.contains(lastFocusedElement)) {
    lastFocusedElement.focus();
  }
  lastFocusedElement = null;
}

function askConfirm({ title, message, danger = false, onConfirm }) {
  if (!confirmOverlay.classList.contains("hidden")) {
    closeConfirm(false);
  }
  lastFocusedElement = document.activeElement;
  confirmTitle.textContent = title;
  confirmMessage.textContent = message;
  confirmYesBtn.classList.toggle("btn-danger", danger);
  confirmYesBtn.classList.toggle("btn-primary", !danger);
  confirmAction = onConfirm;
  confirmOverlay.classList.remove("hidden");
  confirmNoBtn.focus();
}

confirmNoBtn.addEventListener("click", () => closeConfirm());
confirmYesBtn.addEventListener("click", () => {
  const action = confirmAction;
  closeConfirm(false);
  if (typeof action === "function") action();
});
confirmOverlay.addEventListener("click", (e) => {
  if (e.target === confirmOverlay) closeConfirm();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !confirmOverlay.classList.contains("hidden")) {
    closeConfirm();
  }
});

function migrationKey(uid) {
  return MIGRATION_KEY_PREFIX + uid;
}

function isOwner(user) {
  return Boolean(user && user.email === OWNER_EMAIL);
}

function hasMigrated(uid) {
  try {
    return localStorage.getItem(migrationKey(uid)) === "true";
  } catch {
    return false;
  }
}

function markMigrated(uid) {
  try {
    localStorage.setItem(migrationKey(uid), "true");
  } catch {
    // Si localStorage falla, la importación sigue siendo idempotente por ID.
  }
}

function updateImportButton() {
  // La importación se ejecuta automáticamente para la cuenta dueña cuando corresponde.
  // No se muestra botón de importación en la cabecera.
}

function showAuthScreen() {
  authScreen.classList.remove("hidden");
  appContent.classList.add("hidden");
  userArea.classList.add("hidden");
  userEmailEl.textContent = "";
}

function showAppScreen(user) {
  authScreen.classList.add("hidden");
  appContent.classList.remove("hidden");
  userArea.classList.remove("hidden");
  userEmailEl.textContent = user.email || "";
  updateImportButton();
}

function clearRemindersSubscription() {
  if (typeof unsubscribeReminders === "function") {
    unsubscribeReminders();
    unsubscribeReminders = null;
  }
}

function userRemindersCol(uid) {
  return collection(db, "users", uid, "recordatorios");
}

function userReminderDoc(uid, id) {
  return doc(db, "users", uid, "recordatorios", id);
}

function renderReminders() {
  const filtered = reminders.filter((item) => {
    // "Pendiente" muestra solo los que faltan marcar como realizado; "Todos" muestra ambos estados.
    if (currentFilter === "todos") return true;
    return item.status === currentFilter;
  });

  counterEl.textContent = `${filtered.length} ${filtered.length === 1 ? "recordatorio" : "recordatorios"}`;

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="empty-state">No hay recordatorios en esta vista.</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((item) => {
      const isDone = item.status === "realizado";
      const nextStatusLabel = isDone ? "Marcar pendiente" : "Marcar realizado";
      const statusClass = item.status === "realizado" ? "realizado" : "pendiente";
      const title = typeof item.title === "string" ? item.title : "(Sin título)";

      return `
        <article class="reminder-item estado-${statusClass}" data-id="${escapeHTML(item.id)}">
          <div class="reminder-info">
            <div class="reminder-title">${escapeHTML(title)}</div>
            <div class="reminder-meta">
              <span class="badge badge-${statusClass}">${statusClass}</span>
              <span>${formatDateTime(item.datetime)}</span>
            </div>
          </div>
          <div class="reminder-actions">
            <button type="button" class="btn btn-edit" data-action="edit" data-id="${escapeHTML(item.id)}">
              Editar
            </button>
            <button type="button" class="btn btn-toggle" data-action="toggle" data-id="${escapeHTML(item.id)}">
              ${nextStatusLabel}
            </button>
            <button type="button" class="btn btn-delete" data-action="delete" data-id="${escapeHTML(item.id)}">
              Eliminar
            </button>
          </div>
        </article>
      `;
    })
    .join("");
}

function startEdit(id) {
  const target = reminders.find((item) => item.id === id);
  if (!target) return;

  editingId = id;
  titleInput.value = target.title || "";
  datetimeInput.value = target.datetime || getCurrentLocalDateTime();
  submitBtn.textContent = "Guardar cambios";
  titleInput.focus();
}

function subscribeReminders(uid) {
  clearRemindersSubscription();
  const q = query(userRemindersCol(uid), orderBy("createdAt", "desc"));
  unsubscribeReminders = onSnapshot(
    q,
    (snapshot) => {
      reminders = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }));
      renderReminders();
    },
    (err) => {
      console.error("Error al escuchar Firestore:", err);
      listEl.innerHTML = `<div class="empty-state">No se pudieron cargar tus recordatorios. Revisa tu conexión o permisos.</div>`;
    }
  );
}

async function importLegacyRemindersForOwner(user, { manual = false } = {}) {
  if (!isOwner(user)) return { imported: 0, skipped: 0, already: true };
  if (hasMigrated(user.uid)) {
    updateImportButton();
    return { imported: 0, skipped: 0, already: true };
  }
  if (migrationInFlight) return { imported: 0, skipped: 0, already: false };

  migrationInFlight = true;

  setAuthMessage(manual ? "Importando respaldos..." : "");

  try {
    const legacySnap = await getDocs(collection(db, LEGACY_COLLECTION));
    let imported = 0;
    let skipped = 0;

    for (const legacyDoc of legacySnap.docs) {
      const destRef = userReminderDoc(user.uid, legacyDoc.id);
      const existing = await getDoc(destRef);
      if (existing.exists()) {
        skipped += 1;
        continue;
      }
      // Copia segura: mantiene todos los campos originales (título, fecha/hora, estado, descripción, etc.)
      await setDoc(destRef, legacyDoc.data());
      imported += 1;
    }

    markMigrated(user.uid);
    updateImportButton();
    if (manual) {
      setAuthMessage(`Respaldo importado: ${imported} nuevo(s), ${skipped} ya existente(s).`);
    } else {
      setAuthMessage("");
    }
    return { imported, skipped, already: false };
  } catch (err) {
    console.error("Error al importar respaldos:", err);
    // Silencioso en auto-importación para no ensuciar la UI; queda retry en próximo inicio si no se marcó.
    if (manual) {
      setAuthMessage("No se pudieron importar los respaldos. Intenta de nuevo.", true);
    }
    return { imported: 0, skipped: 0, already: false, error: err };
  } finally {
    migrationInFlight = false;
  }
}

async function handleLogin() {
  setAuthMessage("");
  loginBtn.disabled = true;
  try {
    await signInWithPopup(auth, provider);
    // onAuthStateChanged se encarga del resto.
  } catch (err) {
    const code = err && err.code ? err.code : "";
    // Fallback a redirect cuando el popup no es viable.
    if (
      code === "auth/popup-blocked" ||
      code === "auth/popup-closed-by-user" ||
      code === "auth/cancelled-popup-request" ||
      code === "auth/operation-not-supported-in-this-environment"
    ) {
      try {
        await signInWithRedirect(auth, provider);
        return;
      } catch (redirectErr) {
        console.error("Error en signInWithRedirect:", redirectErr);
        setAuthMessage("No se pudo iniciar sesión. Intenta de nuevo.", true);
      }
    } else if (code === "auth/unauthorized-domain") {
      setAuthMessage("Este dominio no está autorizado para iniciar sesión en Firebase.", true);
    } else if (code) {
      console.error("Error de inicio de sesión:", err);
      setAuthMessage("No se pudo iniciar sesión. Intenta de nuevo.", true);
    } else {
      console.error("Error de inicio de sesión:", err);
      setAuthMessage("No se pudo iniciar sesión. Intenta de nuevo.", true);
    }
  } finally {
    loginBtn.disabled = false;
  }
}

async function handleLogout() {
  setAuthMessage("");
  try {
    await signOut(auth);
  } catch (err) {
    console.error("Error al cerrar sesión:", err);
    alert("No se pudo cerrar sesión. Intenta de nuevo.");
  }
}

loginBtn.addEventListener("click", handleLogin);
logoutBtn.addEventListener("click", handleLogout);

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const title = titleInput.value.trim();
  const datetime = datetimeInput.value || getCurrentLocalDateTime();
  if (!title) return;

  submitBtn.disabled = true;
  try {
    if (editingId) {
      const ref = userReminderDoc(currentUser.uid, editingId);
      await updateDoc(ref, { title, datetime });
    } else {
      await addDoc(userRemindersCol(currentUser.uid), {
        title,
        datetime,
        status: "pendiente",
        createdAt: serverTimestamp(),
      });
    }
    resetFormMode();
    titleInput.focus();
  } catch (err) {
    console.error("Error al guardar en Firestore:", err);
    alert("No se pudo guardar el recordatorio. Revisa tu conexión o permisos.");
  } finally {
    submitBtn.disabled = false;
  }
});

async function performToggle(id, nextStatus) {
  if (!currentUser) return;
  const target = reminders.find((item) => item.id === id);
  if (!target) return;

  try {
    await updateDoc(userReminderDoc(currentUser.uid, id), { status: nextStatus });
    // Actualiza el estado local y vuelve a renderizar.
    // Si estás en "Pendiente", el realizado desaparece de esa vista
    // pero queda guardado y visible en "Todos" y en "Realizado".
    target.status = nextStatus;
    renderReminders();
  } catch (err) {
    console.error("Error al actualizar:", err);
    alert("Ocurrió un error al sincronizar el cambio.");
  }
}

async function performDelete(id) {
  if (!currentUser) return;

  try {
    if (editingId === id) resetFormMode();
    await deleteDoc(userReminderDoc(currentUser.uid, id));
  } catch (err) {
    console.error("Error al eliminar:", err);
    alert("Ocurrió un error al sincronizar el cambio.");
  }
}

listEl.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn || !currentUser) return;

  const { action, id } = btn.dataset;
  const target = reminders.find((item) => item.id === id);
  if (!target) return;

  const title = typeof target.title === "string" ? target.title : "(Sin título)";

  if (action === "edit") {
    askConfirm({
      title: "¿Editar recordatorio?",
      message: `Se abrirá el formulario para editar "${title}".`,
      onConfirm: () => startEdit(id),
    });
    return;
  }

  if (action === "toggle") {
    const nextStatus = target.status === "pendiente" ? "realizado" : "pendiente";
    askConfirm({
      title: nextStatus === "realizado" ? "¿Marcar como realizado?" : "¿Marcar como pendiente?",
      message: `¿Deseas cambiar el estado de "${title}" a ${nextStatus}?`,
      onConfirm: () => performToggle(id, nextStatus),
    });
    return;
  }

  if (action === "delete") {
    askConfirm({
      title: "¿Eliminar recordatorio?",
      message: `Se eliminará "${title}" de forma permanente.`,
      danger: true,
      onConfirm: () => performDelete(id),
    });
  }
});

filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    filterButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    renderReminders();
  });
});

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  clearRemindersSubscription();
  reminders = [];
  editingId = null;
  currentFilter = "pendiente";
  filterButtons.forEach((b) => b.classList.toggle("active", b.dataset.filter === "pendiente"));

  if (!user) {
    showAuthScreen();
    resetFormMode();
    renderReminders();
    return;
  }

  showAppScreen(user);
  resetFormMode();
  renderReminders();
  // Suscribirse solo después de autenticación.
  subscribeReminders(user.uid);
  // Importación segura (solo dueño) sin borrar la colección raíz.
  await importLegacyRemindersForOwner(user, { manual: false });
});

// Estado inicial: no consultar recordatorios antes de autenticarse.
setDefaultDateTime();
showAuthScreen();
renderReminders();