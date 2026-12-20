// =========================================================================
// ARCHIVO MAESTRO DEL CLIENTE
// Para cada cliente nuevo, solo reemplaza los valores dentro de FIREBASE_CLIENTE
// con el bloque que te entrega Firebase Console.
// =========================================================================

export const FIREBASE_CLIENTE = {
  apiKey: "AIzaSyDKu5d3Q6FQEqvV13AnQ_VMmbWJMACK0e4",
  authDomain: "securitytec-2ba7f.firebaseapp.com",
  projectId: "securitytec-2ba7f",
  storageBucket: "securitytec-2ba7f.firebasestorage.app",
  messagingSenderId: "836646172923",
  appId: "1:836646172923:web:95ccca56972f96cb34d85e"
};

export const OPCIONES_CLIENTE = {
  // false = oculta las credenciales y controles técnicos de Firebase al cliente final
  // true  = muestra todo el panel técnico de Firebase (para pruebas tuyas)
  modoDesarrollador: false,

  // Contraseña inicial de acceso (el cliente luego la puede cambiar en Configuración)
  claveInicial: 'admin123'
};