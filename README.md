# \# Web-Recordatorio (notas-day)

# 

# Aplicación web responsive para gestionar recordatorios y notas personales desde celular o computadora, con cuentas independientes por usuario y sincronización en la nube.

# 

# Enlace en vivo: https://notas-day.web.app/

# 

# \## Características principales

# 

# \- \*\*Inicio desde cero por usuario:\*\* Cada persona crea su cuenta o inicia sesión con su correo electrónico y cuenta con su propio espacio privado de recordatorios vacío al registrarse.

# \- \*\*Sincronización en la nube:\*\* Los recordatorios se guardan y actualizan en tiempo real mediante \*\*Firebase Firestore\*\*, permitiendo acceder a ellos desde cualquier dispositivo.

# \- \*\*Diseño responsive:\*\* Interfaz limpia y cómoda optimizada tanto para pantallas móviles como de escritorio.

# \- \*\*Reglas de seguridad:\*\* Cada usuario solo puede leer, crear, editar y eliminar sus propios recordatorios.

# 

# \## Tecnologías utilizadas

# 

# \- \*\*Frontend:\*\* HTML5, CSS3, JavaScript (Vanilla JS)

# \- \*\*Autenticación y Base de Datos:\*\* Firebase Authentication (Correo electrónico) y Cloud Firestore

# \- \*\*Despliegue:\*\* Firebase Hosting

# 

# \## Estructura del proyecto

# 

# \- `index.html` — Estructura principal de la aplicación y vistas de acceso/recordatorios.

# \- `styles.css` — Estilos visuales y adaptación responsive para móvil y escritorio.

# \- `app.js` — Lógica de autenticación, gestión de recordatorios y conexión con Firestore.

# \- `firebase.json` / `.firebaserc` — Configuración de hosting y proyecto en Firebase.

# \- `firestore.rules` / `firestore.indexes.json` — Reglas de seguridad e índices de la base de datos.

# 

# \## Uso y despliegue

# 

# 1\. \*\*Ejecución local:\*\* Abre `index.html` en tu navegador (o usa una extensión como \*Live Server\*).

# 2\. \*\*Despliegue en Firebase Hosting:\*\*

# 

# ```bash

# firebase deploy

