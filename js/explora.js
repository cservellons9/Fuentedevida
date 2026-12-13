// FOTOGRAFÍAS DEL TOUR: reemplaza cada valor src por el enlace de tu imagen.

const tourAreas = [
  { 
    title: "Entrada",
    description: "Conoce el acceso principal a las instalaciones de Fuente de Vida.",
    detail: "Aquí comienza el recorrido por las distintas áreas de la empresa.",
    photos: [
      { label: "Vista panorámica de la entrada", src: "img/Banner.jpg" }
    ]
  },

  { 
    title: "Despacho 1",
    description: "En esta área se encuentran los camiones cisterna de agua ubicados en la entrada.",
    detail: "Este espacio permite observar los camiones cisterna que forman parte del servicio de distribución.",
    photos: [
      { label: "Vista general de los camiones cisterna", src: "img/cisterna.jpg" },
      { label: "Detalle del camión", src: "img/cisternadetalle.jpeg" }
    ]
  },

  { 
    title: "Despacho 2",
    description: "Área donde se encuentran los tanques de almacenamiento y se realiza el llenado de agua en los barriles.",
    detail: "Las fotografías muestran los tanques, las tuberías y la zona de llenado.",
    photos: [
      { label: "Panorámica de los tanques", src: "img/Tour-virtual.jpeg" },
      { label: "Vista general del área", src: "img/foto1.jpeg" },
      { label: "Zona de llenado", src: "img/llenado 3.jpeg" },
      { label: "Tanques de almacenamiento", src: "img/llenado 2.jpeg" }
    ]
  },

  { 
    title: "Recepción",
    description: "Punto de atención para las personas que visitan las instalaciones.",
    detail: "Aquí se encuentra la ventanilla con avisos, horarios e información para los visitantes.",
    photos: [
      { label: "Vista general de recepción", src: "img/recepcion.jpeg" },
      { label: "Detalle de la ventanilla", src: "img/recepcion-ventanilla.jpeg" }
    ]
  },

  { 
    title: "Centro de control",
    description: "Espacio equipado con paneles y tableros eléctricos que forman parte de las instalaciones.",
    detail: "La fotografía permite identificar visualmente los paneles e indicadores del área.",
    photos: [
      { label: "Paneles del centro de control", src: "img/centro-control.jpeg" }
    ]
  }
];

let currentArea = 0;
let currentPhoto = 0;
const areaTabs = document.querySelectorAll(".area-tab");
const mainPhoto = document.getElementById("main-photo");
const mainPhotoLabel = document.getElementById("main-photo-label");
const thumbnailList = document.getElementById("thumbnail-list");
const photoCounter = document.getElementById("photo-counter");
const areaKicker = document.getElementById("area-kicker");
const areaTitle = document.getElementById("area-title");
const areaDescription = document.getElementById("area-description");
const areaDetail = document.getElementById("area-detail");
const previousButton = document.getElementById("previous-area");
const nextButton = document.getElementById("next-area");
const progressFill = document.getElementById("progress-fill");
const progressLabel = document.getElementById("progress-label");
function showPhoto(index) {
  const photos = tourAreas[currentArea].photos;
  currentPhoto = Math.max(0, Math.min(index, photos.length - 1));
  const photo = photos[currentPhoto];
  mainPhoto.innerHTML = "";
  const img = document.createElement("img");
  img.className = "tour-main-image";
  img.src = photo.src;
  img.alt = photo.label;
  img.onerror = () => {
    mainPhoto.innerHTML = `<div class="photo-placeholder__fallback"><strong>Falta agregar esta fotografía</strong><small>Busca el campo src correspondiente en js/explora.js y pega el enlace.</small></div>`;
  };
  mainPhoto.appendChild(img);
  photoCounter.textContent = `${currentPhoto + 1} / ${photos.length}`;
  thumbnailList.innerHTML = "";
  if (photos.length > 1) {
    photos.forEach((item, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `thumbnail-placeholder${i === currentPhoto ? " is-selected" : ""}`;
      button.setAttribute("aria-label", `Seleccionar fotografía: ${item.label}`);
      button.setAttribute("aria-pressed", String(i === currentPhoto));
      button.innerHTML = `<span>FOTO ${String(i + 1).padStart(2, "0")}</span><small>${item.label}</small>`;
      button.addEventListener("click", () => showPhoto(i));
      thumbnailList.appendChild(button);
    });
  }
}
function showArea(index) {
  currentArea = Math.max(0, Math.min(index, tourAreas.length - 1));
  const area = tourAreas[currentArea];
  areaKicker.textContent = `ÁREA ${String(currentArea + 1).padStart(2, "0")}`;
  areaTitle.textContent = area.title;
  areaDescription.textContent = area.description;
  areaDetail.textContent = area.detail;
  areaTabs.forEach((tab, i) => {
    const active = i === currentArea;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-pressed", String(active));
  });
  previousButton.disabled = currentArea === 0;
  nextButton.disabled = currentArea === tourAreas.length - 1;
  progressFill.style.width = `${((currentArea + 1) / tourAreas.length) * 100}%`;
  progressLabel.textContent = `Área ${currentArea + 1} de ${tourAreas.length}`;
  showPhoto(0);
}
areaTabs.forEach(tab => tab.addEventListener("click", () => showArea(Number(tab.dataset.area))));
previousButton.addEventListener("click", () => showArea(currentArea - 1));
nextButton.addEventListener("click", () => showArea(currentArea + 1));
// Atajos de teclado para avanzar por el recorrido cuando el foco está en sus controles.
document.addEventListener("keydown", event => {
  if (event.altKey && event.key === "ArrowRight") showArea(currentArea + 1);
  if (event.altKey && event.key === "ArrowLeft") showArea(currentArea - 1);
});
showArea(0);
