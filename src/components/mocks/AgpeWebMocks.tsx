import { Banner, Btn, Card, Cell, Chip, Col, Kpi, Link, Main, MockFrame, Row, Sheet, Steps, Table, Title } from "./MockParts";

/** Mismo caso del ejemplo de la portada (features/liquidacionagpe/lib/ejemplo.ts): casa con 5 kW, noviembre de 2026. */
const breakdown: [string, string][] = [
  ["Crédito de energía permutado (Exc1)", "378 kWh"],
  ["Excedentes sobre la importación (Exc2)", "72 kWh"],
  ["Energía neta a CU", "$ 0"],
  ["Comercialización del crédito", "−$ 24.570"],
  ["Exc2 a precio de bolsa, hora a hora", "$ 44.927"],
];

export function AgpeWebHero() {
  return (
    <MockFrame url="andresbadillo.co/liquidacionagpe/resultado" label="Maqueta del resultado de un mes: energía importada y entregada, desglose y valor de los excedentes a favor del usuario">
      <Main>
        <Title sub="Así se calcula el valor de tus excedentes del mes">Noviembre de 2026</Title>
        <Row>
          <Kpi label="Importada" value="378 kWh" />
          <Kpi label="Entregada a la red" value="450 kWh" />
          <Kpi label="Saldo a favor (VE)" value="$ 20.357" accent />
        </Row>
        <Card title="Desglose de noviembre de 2026">
          <Table
            head={["Concepto", "Valor"]}
            right={[1]}
            rows={[
              ...breakdown.map(([label, value]) => [label, value]),
              [
                <Cell key="l" strong>
                  Valor de los excedentes (VE)
                </Cell>,
                <Cell key="v" strong>
                  $ 20.357
                </Cell>,
              ],
            ]}
          />
        </Card>
        <Row>
          <Btn>Descargar PDF</Btn>
          <Link>Enviármelo por correo</Link>
        </Row>
      </Main>
    </MockFrame>
  );
}

export function AgpeWebNueva() {
  return (
    <MockFrame url="andresbadillo.co/liquidacionagpe/nueva" label="Maqueta de una nueva liquidación en tres pasos: plantilla, archivo revisado y dos valores de la factura">
      <Main>
        <Title sub="La plantilla del mes, tu archivo y dos valores de tu factura">Nueva liquidación</Title>
        <Steps
          items={[
            { name: "Plantilla", note: "Excel del mes", state: "done" },
            { name: "Archivo", note: "Energía hora a hora", state: "done" },
            { name: "Factura", note: "CU y Cvm,i,j", state: "active" },
          ]}
        />
        <Banner>Archivo listo: noviembre de 2026</Banner>
        <Row>
          <Kpi label="Energía importada" value="378 kWh" />
          <Kpi label="Entregada a la red" value="450 kWh" />
        </Row>
        <Card title="Valores de la factura de noviembre">
          <Row>
            <Kpi label="CU: costo unitario" value="$ 850/kWh" />
            <Kpi label="Cvm,i,j: comercialización" value="$ 65/kWh" />
          </Row>
        </Card>
        <Row>
          <Btn>Liquidar</Btn>
        </Row>
      </Main>
    </MockFrame>
  );
}

export function AgpeWebPdf() {
  return (
    <MockFrame url="andresbadillo.co/liquidacionagpe/panel" label="Maqueta del panel con el historial de liquidaciones y el PDF que llega por correo">
      <Main>
        <Title sub="Casa con 5 kW de paneles">Tu panel</Title>
        <Row gap={14}>
          <Col grow={1}>
            <Card title="Historial">
              <Table
                head={["Mes", "Entregada", "VE", "Estado"]}
                right={[1, 2]}
                rows={[
                  ["Diciembre", "212 kWh", "$ 6.480", <Chip key="p" tone="accent">Preliminar</Chip>],
                  ["Noviembre", "450 kWh", "$ 20.357", <Chip key="d" tone="ok">Definitiva</Chip>],
                  ["Octubre", "431 kWh", "$ 17.902", <Chip key="d" tone="ok">Definitiva</Chip>],
                  ["Septiembre", "468 kWh", "$ 22.115", <Chip key="d" tone="ok">Definitiva</Chip>],
                  ["Agosto", "472 kWh", "$ 21.340", <Chip key="d" tone="ok">Definitiva</Chip>],
                  ["Julio", "455 kWh", "$ 19.870", <Chip key="d" tone="ok">Definitiva</Chip>],
                ]}
              />
            </Card>
            <Banner>Te enviamos el PDF a tu correo</Banner>
            <Row>
              <Btn>Nueva liquidación</Btn>
            </Row>
          </Col>
          <Col width={250}>
            <Sheet head="PDF · Noviembre de 2026">
              <div style={{ padding: "8px 10px" }}>
                <Table
                  head={["Concepto", "Valor"]}
                  right={[1]}
                  rows={[
                    ["Exc1", "378 kWh"],
                    ["Exc2", "72 kWh"],
                    ["Comercialización", "−$ 24.570"],
                    ["Exc2 a bolsa", "$ 44.927"],
                    [
                      <Cell key="l" strong>
                        VE
                      </Cell>,
                      <Cell key="v" strong>
                        $ 20.357
                      </Cell>,
                    ],
                  ]}
                />
                <div style={{ marginTop: 8, color: "var(--muted)" }}>Cálculo de referencia. Precios de bolsa: XM.</div>
              </div>
            </Sheet>
          </Col>
        </Row>
      </Main>
    </MockFrame>
  );
}
