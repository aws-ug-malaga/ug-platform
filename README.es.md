# ug-platform 🐟

**Todo lo que tiene en marcha el AWS User Group Málaga, como servicios
independientes en un solo repositorio:** la web pública, la API de asistentes
que usa el CLI `awsugm` y la cartilla digital de sellos (en Málaga, la
*Cartilla de Espetos*). Open source para que cualquier user group lo replique.

> 🇬🇧 [Read in English](README.md)

## Servicios

| Servicio | Qué es | Autor |
| --- | --- | --- |
| [`website`](services/website) | Web pública: página estática, eventos sincronizados desde Meetup, formulario de contacto | Hugo ([hugojm](https://github.com/hugojm)) |
| [`attendee-api`](services/attendee-api) | API del [CLI `awsugm`](services/attendee-api/cli): meetups, preguntas en directo, sorteos, propuestas de charla | Hugo ([hugojm](https://github.com/hugojm)) |
| [`loyalty-card-identity`](services/loyalty-card-identity) | Cuentas de miembros (Cognito, grupo `organizers`) | Fer ([makinaone](https://github.com/makinaone)) |
| [`loyalty-card-api`](services/loyalty-card-api) | Cartillas, eventos, sellos y premios | Fer ([makinaone](https://github.com/makinaone)) |
| [`loyalty-card-app`](services/loyalty-card-app) | PWA de miembros: unirse con QR, sellar con NFC, todas las cartillas en 3D | Fer ([makinaone](https://github.com/makinaone)) |
| [`loyalty-card-admin`](services/loyalty-card-admin) | Panel de organizadores: cartillas, eventos, ventanas de activación, premios | Fer ([makinaone](https://github.com/makinaone)) |
| [`platform-core`](services/platform-core) | Bus de eventos y alarma de coste de un grupo; rol de despliegue de GitHub | |

Cada servicio tiene su propio stack de CDK, sus datos, sus tests y su workflow
de despliegue, y se puede desplegar solo. Se encuentran a través de parámetros
de SSM y se comunican con un bus de EventBridge; no comparten nada más. Ver
[docs/architecture.md](docs/architecture.md).

```text
services/<servicio>/    una carpeta por microservicio
packages/contracts/     nombres de parámetros SSM y tipos de eventos: el único contrato entre servicios
packages/cdk-common/    utilidades de CDK (config del grupo, hosting estático, SSM)
packages/web-common/    código de navegador común a loyalty-card-app y loyalty-card-admin (config, i18n, cartilla 3D)
groups/<grupo>/         una carpeta por user group: group.json + arte. example/ es neutro, malaga/ es el nuestro
docs/                   arquitectura, despliegue, documentación de la cartilla
```

El arte de cartillas y pegatinas se hace con el plugin `ug-loyalty-card` de
[ug-skills](https://github.com/aws-ug-malaga/ug-skills), y la mascota con
`ug-mascot`, del mismo marketplace.

## La cartilla en un minuto

Los miembros se unen a la cartilla del año escaneando un QR en un evento y
consiguen un sello acercando el móvil a una etiqueta NFC mientras los
organizadores tienen abierta la ventana de activación. Algunas casillas
esconden premio (la app nunca dice cuál). Cada año y cada cartilla especial
(un Community Day...) se queda en la estantería del miembro, en 3D. Más en
[docs/loyalty-card/architecture.md](docs/loyalty-card/architecture.md).

## Monta tu propia cartilla (unos 15 minutos)

Necesitas Node.js 22+, una cuenta de AWS y credenciales de AWS en el terminal.

```bash
git clone https://github.com/aws-ug-malaga/ug-platform && cd ug-platform
npm install
cp -r groups/example groups/mi-ug        # y edita groups/mi-ug/group.json y assets/
npx cdk bootstrap                         # una vez por cuenta y región
UG_GROUP=mi-ug npm run deploy:loyalty-card    # los cinco servicios de la cartilla, en orden
```

Después hazte organizador y crea tu primera cartilla:
[docs/deploy.md](docs/deploy.md). Personalízalo:
[docs/loyalty-card/customization.md](docs/loyalty-card/customization.md).
Pruébalo sin AWS: `UG_GROUP=malaga npm run dev -w services/loyalty-card-app` y abre
http://localhost:5173/demo.

## ¿Cuánto cuesta?

Para un grupo de unos cientos de miembros y un evento al mes, la cartilla cuesta
más o menos **entre 0 y 5 $ al mes**: Cognito, Lambda, API Gateway, DynamoDB y
EventBridge se quedan en la capa gratuita o cerca a ese tamaño. Costes fijos:
Secrets Manager (~0,40 $/mes) y, si lo usas, un dominio propio (Route 53
~0,50 $/mes más el dominio). La web cuesta lo que un café al año.
Pon `aws.budgetUsdPerMonth` y `aws.budgetAlertEmail` en `group.json` y
`platform-core` crea una alerta de AWS Budgets. Revisa la
[calculadora de precios de AWS](https://calculator.aws/) para tu región.

## Borrarlo todo

```bash
UG_GROUP=mi-ug npm run destroy:loyalty-card
```

Los datos de los miembros (tabla, user pool, clave de tokens) se conservan salvo
que antes pongas `aws.retainDataOnDestroy` a `false`. Detalles en
[docs/deploy.md](docs/deploy.md#removing-it).

## Licencias

- **Código:** [Apache License 2.0](LICENSE), salvo `services/website` y
  `services/attendee-api`, que son [MIT](services/website/LICENSE).
- **Arte de la cartilla** (espetos y cartillas de `groups/malaga/`):
  [CC BY-NC-SA 4.0](LICENSE-ART). El arte de `groups/example/` es Apache 2.0.
- **Boqui**, la mascota, viene de [ug-mascot](https://github.com/aws-ug-malaga/ug-mascot),
  de Hugo, y mantiene su licencia. El logo y el arte de la web son del grupo
  (ver [services/website/LICENSE](services/website/LICENSE)).

Es un proyecto de comunidad, sin relación con Amazon Web Services ni
respaldado por AWS. Ver [NOTICE](NOTICE).
