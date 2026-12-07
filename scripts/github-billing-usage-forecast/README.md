# GitHub Billing Included Usage Forecast

Shows projected end-of-period usage below the **Included usage (Compute)** figures on GitHub Billing. The forecast divides current usage by elapsed calendar days, including today, and multiplies that daily average by the number of days in the billing period.

The script uses the billing period displayed on the page when available. Otherwise it uses the current calendar month in the browser's time zone. A projection from 80% through 100% of the included amount shows a warning. Above 100%, the warning includes the projected overage.

## Installation

1. Install Tampermonkey.
2. Open the [script installation link](https://raw.githubusercontent.com/askalee/aska-userscripts/main/scripts/github-billing-usage-forecast/github-billing-usage-forecast.user.js) and confirm installation.
3. Open a GitHub Billing page that shows included usage.

## Supported URLs

- Personal accounts at `https://github.com/settings/billing*`
- Organizations at `https://github.com/organizations/*/settings/billing*`
- Enterprises at `https://github.com/enterprises/*/settings/billing*`
