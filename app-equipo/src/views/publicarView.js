// Vista previa de lo que se va a publicar (título + letra sin acordes de
// cada categoría con canción elegida) y el botón que efectivamente lo sube a
// Supabase. El botón "Publicar" solo funciona con sesión iniciada — sin
// sesión, ni siquiera lo intenta (y aunque lo intentara, la base de datos lo
// rechaza igual por RLS, ver supabase/schema.sql).
import { getMisa } from '../storage/db.js';
import { buildPublishPayload, publishMisa } from '../liturgia/publicar.js';
import { getSession } from '../storage/auth.js';
import { isSupabaseConfigured } from '../storage/supabaseClient.js';
import { getCurrentSpaceKey, getSpaceLabel } from '../storage/settings.js';
import { tituloConFecha } from '../liturgia/misasGuardadas.js';

export async function renderPublicarView(container, { fecha, hora = '' }) {
  const misa = await getMisa(getCurrentSpaceKey(), fecha, hora);
  const volverHref = `#/misa/${fecha}/${encodeURIComponent(hora)}`;

  if (!misa) {
    container.innerHTML = `
      <div class="topbar">
        <a class="btn" href="${volverHref}">← Lista de misa</a>
        <h2>Publicar</h2>
        <span></span>
      </div>
      <div class="empty-state">Todavía no armaste esta lista. <a href="${volverHref}">Armarla ahora</a>.</div>
    `;
    return;
  }

  const [items, session] = await Promise.all([buildPublishPayload(misa), getSession()]);
  const loggedIn = Boolean(session);

  container.innerHTML = `
    <div class="topbar">
      <a class="btn" href="${volverHref}">← Lista de misa</a>
      <h2>Publicar — ${escapeHtml(tituloConFecha(fecha, hora))} — ${escapeHtml(getSpaceLabel(getCurrentSpaceKey()))}</h2>
      <span></span>
    </div>
    <div class="form-view publicar-view">
      ${
        !isSupabaseConfigured
          ? `<div class="warning-box">Falta configurar Supabase en <code>src/storage/supabaseClient.js</code>.</div>`
          : !loggedIn
          ? `<div class="warning-box">
              Iniciá sesión para poder publicar.
              <a href="#/login?returnTo=${encodeURIComponent(`/publicar/${fecha}/${hora}`)}">Ingresar</a>
            </div>`
          : ''
      }

      ${
        items.length === 0
          ? `<div class="empty-state">No hay ninguna canción elegida todavía en esta lista.</div>`
          : `<ul class="publicar-preview">
              ${items
                .map(
                  (item) => `
                <li>
                  <strong>${escapeHtml(item.categoria)}</strong> — ${escapeHtml(item.titulo_cancion)}
                </li>`
                )
                .join('')}
            </ul>`
      }

      <!-- Fijo al pie: el botón y el resultado se ven sin bajar por la lista. -->
      <div class="sticky-actions sticky-actions-col">
        <div id="publish-status" class="warning-box" hidden></div>
        <button
          class="btn btn-accent"
          id="publish-btn"
          ${loggedIn && isSupabaseConfigured && items.length ? '' : 'disabled'}
        >
          Publicar lista de hoy
        </button>
      </div>
    </div>
  `;

  const publishBtn = container.querySelector('#publish-btn');
  const statusEl = container.querySelector('#publish-status');

  publishBtn.addEventListener('click', async () => {
    publishBtn.disabled = true;
    publishBtn.textContent = 'Publicando...';
    statusEl.hidden = true;
    try {
      await publishMisa(misa);
      statusEl.textContent = '✓ Lista publicada. Ya se puede ver escaneando el QR.';
      statusEl.hidden = false;
    } catch (err) {
      statusEl.textContent =
        err.message === 'Failed to fetch'
          ? 'No hay conexión ahora. La lista queda guardada en el dispositivo — podés reintentar publicar más tarde.'
          : err.code === '42501'
          ? 'Tu usuario no tiene permiso para publicar en esta parroquia.'
          : `No se pudo publicar: ${err.message}`;
      statusEl.hidden = false;
    } finally {
      publishBtn.disabled = false;
      publishBtn.textContent = 'Publicar lista de hoy';
    }
  });
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
