/**
 * Preguntas frecuentes de la landing. Cada respuesta se entiende sola (los motores de respuesta la
 * citan sin el resto de la página) y dice lo mismo que la metodología: si esa cambia, cambia aquí.
 */
export const PREGUNTAS = [
  {
    pregunta: "¿Qué es un AGPE?",
    respuesta:
      "AGPE significa autogenerador a pequeña escala: un usuario que produce su propia energía, por ejemplo con paneles solares, y puede entregar a la red lo que le sobra. Esta herramienta aplica a los que tienen hasta 100 kW instalados y usan fuentes renovables (FNCER).",
  },
  {
    pregunta: "¿Cómo se liquidan los excedentes de energía de un AGPE en Colombia?",
    respuesta:
      "Primero se cruza, kWh por kWh, la energía que entregaste a la red en el mes con la que tomaste de ella. Por ese crédito (Exc1) se cobra el costo de comercialización. Si entregaste más de lo que tomaste, la diferencia (Exc2) se paga al precio de bolsa de la hora en que la entregaste. La regla está en el artículo 26 de la Resolución CREG 174 de 2021, modificado por la Resolución CREG 101 072 de 2025.",
  },
  {
    pregunta: "¿Cuál es la diferencia entre Exc1 y Exc2?",
    respuesta:
      "Exc1 es la energía entregada hasta igualar la que importaste en el mes: funciona como un crédito de energía. Exc2 es lo que entregaste por encima de esa importación: se paga hora a hora al precio de bolsa. Se acumula desde la primera hora del mes, y Exc2 empieza en la hora en que lo entregado iguala o supera la importación del mes.",
  },
  {
    pregunta: "¿Qué necesito para calcular mi liquidación?",
    respuesta:
      "Tres cosas: la energía hora a hora de tu medidor en el mes (la que tomaste y la que entregaste), y el costo unitario (CU) y el costo de comercialización (Cvm,i,j) de tu factura de ese mismo mes. Los precios de bolsa los consulta la herramienta en XM.",
  },
  {
    pregunta: "¿Desde cuándo puedo liquidar un mes con precios definitivos?",
    respuesta:
      "Desde el día 8 del mes siguiente. XM publica los precios de bolsa definitivos de un mes entre el 5 y el 7 del mes siguiente; una liquidación hecha antes queda como preliminar.",
  },
  {
    pregunta: "¿El resultado reemplaza la factura de mi comercializador?",
    respuesta:
      "No. Es un cálculo de referencia para entender y revisar tu factura. Llega hasta el valor de los excedentes (VE) y no calcula contribución, alumbrado público ni otros cargos.",
  },
  {
    pregunta: "¿Cuánto cuesta usar la herramienta?",
    respuesta: "Es gratis. Solo necesitas crear una cuenta con tu correo, Google o Microsoft.",
  },
] as const;
