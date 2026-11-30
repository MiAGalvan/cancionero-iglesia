// Cliente de Supabase, usado SOLO para publicar la lista de la misa (y para
// el login del equipo). El resto de la app (cancionero, visor, listas)
// nunca toca esto y sigue andando sin internet.
//
// ⚠️ COMPLETAR ANTES DE USAR "Publicar":
// 1. Entrá a tu proyecto en https://supabase.com/dashboard
// 2. Settings → API → copiá "Project URL" y "anon public" key
// 3. Pegalas acá abajo (la anon key NO es secreta: está pensada para vivir en
//    el código del frontend, la seguridad real la da RLS en la base de datos,
//    ver supabase/schema.sql).
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://mfmlbykzraejkcrdkjpw.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1mbWxieWt6cmFlamtjcmRranB3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODUxMDUyMTAsImV4cCI6MjEwMDY4MTIxMH0.qb8QMD6zEy-Pk182-Q0qKa_EVwIMQTEw6KYiJhm77SM';

export const isSupabaseConfigured =
  !SUPABASE_URL.includes('TU-PROYECTO') && !SUPABASE_ANON_KEY.includes('TU-ANON-KEY');

// --- Que NADA espere a la red cuando no hay señal ---------------------------
// La app tiene que seguir andando sin internet (en la misa se apagan los
// datos de la tablet). Dos cosas de supabase-js lo rompían:
//  1. Con el token de sesión vencido (dura 1 hora) y sin red, getSession()
//     se queda ~25 segundos reintentando renovarlo antes de rendirse — y
//     CADA consulta a Supabase pasa antes por getSession(), así que toda
//     pantalla que tocara la red quedaba en blanco ese rato.
//  2. Cada consulta que falla por red se reintenta sola 3 veces (1s, 2s, 4s)
//     antes de devolver el error.
// Acá se cortan los dos: sin conexión (o si algo tarda de más) se sigue con
// lo que hay guardado en el dispositivo, sin esperar.
const AUTH_STORAGE_KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
const GET_TIMEOUT_MS = 8000;
const SESSION_WAIT_MS = 2500;
// Si la red no responde (o la sesión no se pudo renovar), durante este rato
// las lecturas siguientes no vuelven a esperar: van directo a lo guardado.
// Sin esto, cada consulta de una pantalla esperaba su propio turno entero.
const RED_CAIDA_MS = 20000;
let redCaidaHasta = 0;
let sesionLentaHasta = 0;

if (typeof window !== 'undefined') {
  // Cuando vuelve la conexión, se prueba de nuevo ya mismo.
  window.addEventListener('online', () => {
    redCaidaHasta = 0;
    sesionLentaHasta = 0;
  });
}

function sinConexion() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

// La sesión tal cual quedó guardada en el dispositivo (aunque el token de
// acceso esté vencido: seguir "logueado" para lo local no necesita red; la
// renovación pasa sola cuando vuelve la conexión). null si no hay sesión.
function leerSesionGuardada() {
  try {
    const session = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY));
    return session && session.user ? session : null;
  } catch {
    return null;
  }
}

// Respuesta de "no hay conexión" que supabase-js entiende como un error común
// (no la reintenta: solo reintenta 503/520). El mensaje coincide con el que
// espera publicarView.js para avisar "No hay conexión ahora".
function respuestaSinConexion() {
  return new Response(JSON.stringify({ message: 'Failed to fetch' }), {
    status: 599,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function fetchSinEsperas(input, init) {
  const url = typeof input === 'string' ? input : input.url;
  // El login/renovación de sesión (/auth/) se deja tal cual: ahí supabase-js
  // distingue "sin red" de "sesión inválida" y no hay que confundirlo.
  if (url.includes('/auth/')) return fetch(input, init);
  if (sinConexion()) return respuestaSinConexion();

  const metodo = (init?.method || (typeof input !== 'string' && input.method) || 'GET').toUpperCase();
  // Publicar / guardar nunca se frena por esto: solo las lecturas.
  if (metodo === 'GET' && Date.now() < redCaidaHasta) return respuestaSinConexion();

  const controller = metodo === 'GET' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), GET_TIMEOUT_MS) : null;
  try {
    const respuesta = await fetch(input, controller && !init?.signal ? { ...init, signal: controller.signal } : init);
    redCaidaHasta = 0;
    return respuesta;
  } catch (err) {
    // Lecturas: un error de red se devuelve ya mismo en vez de dejar que
    // supabase-js espere 7 segundos reintentando. Lo demás (subir una
    // grabación, publicar) sigue fallando como siempre, con el error real.
    if (metodo === 'GET') {
      redCaidaHasta = Date.now() + RED_CAIDA_MS;
      return respuestaSinConexion();
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const supabase = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { fetch: fetchSinEsperas } })
  : null;

if (supabase) {
  const getSessionOriginal = supabase.auth.getSession.bind(supabase.auth);
  // Se reemplaza en la instancia: supabase-js la usa por dentro en cada
  // consulta, así que esto también arregla las consultas, no solo a quien
  // la llama directo (ver storage/auth.js).
  supabase.auth.getSession = () => {
    if (sinConexion() || Date.now() < sesionLentaHasta) {
      return Promise.resolve({ data: { session: leerSesionGuardada() }, error: null });
    }
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        sesionLentaHasta = Date.now() + RED_CAIDA_MS;
        resolve({ data: { session: leerSesionGuardada() }, error: null });
      }, SESSION_WAIT_MS);
      getSessionOriginal().then(
        (result) => {
          clearTimeout(timer);
          resolve(result);
        },
        (error) => {
          clearTimeout(timer);
          sesionLentaHasta = Date.now() + RED_CAIDA_MS;
          resolve({ data: { session: leerSesionGuardada() }, error });
        }
      );
    });
  };
}
