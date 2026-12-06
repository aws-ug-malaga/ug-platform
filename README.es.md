# UG Passport 🐟

**Un pasaporte de sellos digital para los AWS User Groups.** Los miembros se
unen al pasaporte del año escaneando un QR en un evento y consiguen un
*espeto* acercando el móvil a una etiqueta NFC. Algunas casillas esconden
premio. La organización decide cuándo se pueden ganar espetos desde un panel.

Lo ha hecho el [AWS User Group Málaga](groups/malaga/), donde se llama
*Pasaporte de Espetos*, para que cualquier user
group pueda hacer un fork, cambiar un archivo de configuración y desplegarlo
en su propia cuenta de AWS con un comando.

> 🇬🇧 [Read it in English](README.md)

> **Estado: esqueleto inicial.** El backend, la API y una app mínima funcionan
> de principio a fin, pero queda mucho por pulir. Las contribuciones son
> bienvenidas: mira [CONTRIBUTING.md](CONTRIBUTING.md).

## Cómo funciona

- **Solo te unes con el QR.** Un pasaporte aparece en tu app solo después de
  escanear su QR de unirse. Los enlaces caducan (1 día por defecto).
- **Espetos solo con la ventana abierta.** La organización abre y cierra la
  ventana de activación de cada evento. Fuera de ella, la URL de la etiqueta
  NFC no sirve para nada.
- **Un espeto por persona y evento**, garantizado con una transacción de
  DynamoDB.
- **Los premios son secretos.** La app solo dice "¡tienes premio!". Qué premio
  es está en la base de datos y solo lo ve la organización.
- **Pasaporte en 3D.** Cada miembro ve todos sus pasaportes y puede abrirlos,
  cerrarlos y girarlos, con sus espetos pegados en las casillas.
- **Historial para siempre.** Cada año (y cada pasaporte especial, como un
  Community Day) es un pasaporte distinto, y los antiguos siguen visibles.

Arquitectura: PWA en S3 + CloudFront, Amazon Cognito, API Gateway HTTP API,
dos Lambdas (miembros y organización), DynamoDB con una sola tabla y Secrets
Manager para la clave que firma los QR y las etiquetas NFC. Más detalle en
[docs/architecture.md](docs/architecture.md).

## Estructura

| Carpeta | Qué hay |
| --- | --- |
| `backend/` | App de AWS CDK (TypeScript) y las Lambdas |
| `app/` | PWA de miembros (React + Vite) |
| `admin/` | Panel de organización (React + Vite), en `/admin` |
| `packages/web-common/` | Configuración, tema, cliente de la API y traducciones comunes |
| `groups/` | Una carpeta por user group: `group.json` + arte. `example/` es neutro, `malaga/` es el nuestro |
| `docs/` | Arquitectura, despliegue, personalización y etiquetas NFC |

## Despliega el tuyo (unos 15 minutos)

Necesitas Node.js 22+, una cuenta de AWS y credenciales de AWS en la terminal.

```bash
git clone https://github.com/<tu-usuario>/ug-passport && cd ug-passport
npm install
cp -r groups/example groups/mi-ug      # edita groups/mi-ug/group.json y assets/
npx cdk bootstrap                       # una vez por cuenta y región
UG_GROUP=mi-ug npm run deploy
```

Al terminar verás `SiteUrl` (la app) y `AdminUrl`. Regístrate en la app y
hazte organizador:

```bash
aws cognito-idp admin-add-user-to-group \
  --user-pool-id <UserPoolId> --username <tu-email> --group-name organizers
```

Guía completa: [docs/deploy.md](docs/deploy.md). Personalización:
[docs/customization.md](docs/customization.md).

## ¿Cuánto cuesta?

Para un grupo de unos cientos de miembros y un evento al mes, unos
**0 a 5 $ al mes**. Cognito, Lambda, API Gateway y DynamoDB se quedan en la
capa gratuita o cerca a este tamaño. Lo fijo es Secrets Manager (~0,40 $/mes)
y, si lo usáis, un dominio propio (zona de Route 53 ~0,50 $/mes más el
dominio). Las etiquetas NFC NTAG213 cuestan 0,30–1 € cada una. Son
estimaciones: confírmalas con la [calculadora de AWS](https://calculator.aws/).

Si rellenas `aws.budgetUsdPerMonth` y `aws.budgetAlertEmail` en `group.json`,
el despliegue crea una alerta de AWS Budgets.

## Borrarlo todo

```bash
UG_GROUP=mi-ug npm run destroy
```

Por defecto (`aws.retainDataOnDestroy: true`) se **conservan** la tabla de
DynamoDB, los usuarios de Cognito y la clave de los tokens, para no perder los
espetos de nadie por error. Para borrarlos también, pon
`retainDataOnDestroy` a `false`, despliega una vez y después haz el destroy.
Los logs de CloudWatch y el stack de `cdk bootstrap` también se quedan:
bórralos desde la consola si quieres la cuenta limpia.

## Licencias

- **Código:** [Apache License 2.0](LICENSE).
- **Arte** (los espetos y los pasaportes de `groups/malaga/`):
  [CC BY-NC-SA 4.0](LICENSE-ART). El arte de `groups/example/` es Apache 2.0.
- **Boqui**, la mascota, viene de [ug-mascot](https://github.com/hugojm/ug-mascot),
  de Hugo ([hugojm](https://github.com/hugojm)), y mantiene su licencia,
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Aun así, ¡crea tu
  propia mascota para tu grupo!

Es un proyecto de comunidad, sin relación con Amazon Web Services ni
respaldado por AWS. Ver [NOTICE](NOTICE).
