# Named administrator provisioning

The approved login IDs are `justine@knoxite.admin`, `niel@knoxite.admin`,
`chadwick@knoxite.admin` and `ashton@knoxite.admin`. Each is a distinct
administrator account. Public registration rejects the reserved domain.
The account's stored ADMIN role governs access and the existing user ID
attributes sessions and audit records.

## Local rehearsal

From the backend checkout, run `npm run build` and
`node development/ciIntegration.cjs admin-identities.test.js`. This creates an
owned disposable MySQL fixture, applies the approved release baseline and
rehearses the separate contact table there only. The integration test supplies
synthetic values and uses an in-memory mail receipt.

For an interactive rehearsal, use a verified disposable fixture manifest and the
fixture's application database connection. Apply
`prisma/additive/admin-recovery-contact.sql` through the fixture's verified DDL
connection. The compiled `dist/scripts/provision-named-admin.js` accepts one JSON
object from private standard input with `loginId`, `recoveryEmail` and
`initialPassword`. Provide that input from a private password manager or local
secure prompt through a pipe. Keep it out of terminal history, command
arguments, screenshots, output files and Git. The script validates ownership
and a loopback-only fixture before reading secrets. It prints a generic result.

For PowerShell 7 in the backend checkout, with the disposable fixture environment
already loaded, enter the recovery address and password at the local prompts.

```powershell
$loginId = Read-Host 'Approved admin login ID'
$recoveryAddress = Read-Host 'Private recovery address' -MaskInput
$initial = Read-Host 'Individual initial password' -MaskInput
try {
    @{ loginId = $loginId; recoveryEmail = $recoveryAddress; initialPassword = $initial } |
        ConvertTo-Json -Compress |
        node dist/scripts/provision-named-admin.js
    if ($LASTEXITCODE -ne 0) { throw 'Named administrator provisioning refused.' }
} finally {
    Remove-Variable loginId, recoveryAddress, initial
}
```

Use each administrator's privately chosen address. Complete email verification
from that inbox before relying on password recovery.

## Separately authorized hosted procedure

1. Confirm the target identity and obtain approval for the additive SQL and the
   four accounts. Verify the current release ledger, encrypted backup and
   recovery plan. Inspect for collisions between the four login IDs and
   existing records. Preserve the first-admin bootstrap and its empty-database
   check.
2. Rehearse the additive table against an isolated backup and update the
   deployment schema verification baseline as part of the separate schema
   review. The 12 existing release migrations remain the current release
   baseline. The separate SQL is intentionally outside that migration chain.
3. Privately confirm each administrator's identity and recovery address.
   Collect each administrator's own strong initial password through a secure
   handoff. Reuse the established password policy. A student account may already
   use an address chosen for admin recovery. Shared recovery addresses among
   administrator identities are rejected.
4. Apply the approved SQL on the verified target. Have the deployment operator
   call the reviewed `provisionNamedAdministrator` transaction through a
   target-verified private runner using narrowly scoped write credentials. The
   checked-in CLI is limited to disposable fixtures. Review the hosted runner
   and its target binding during the hosted authorization step.
5. Provision each login ID once. Matching repeats preserve the current account
   and password. A conflict stops provisioning of that identity. Confirm distinct
   user IDs and the stored ADMIN roles. Leave student accounts and their sign-in
   methods in place.
6. Each administrator signs in and opens Account Security. Use **Verify recovery
   contact** with their current administrator password. Follow the one-use link
   received at the address on file. Email delivery and links use the existing
   provider. The verification is recorded on the recovery contact, leaving the
   internal login ID's email verification field empty.
7. For recovery, enter the administrator login ID in the existing password reset
   form. A verified contact receives a link bound to the administrator user ID.
   Verify administrator sign-in, password change, session revocation and audit
   attribution, and check that student sign-in still works.

For a failed cutover, retain the independent records and contact data while
reviewing roll-forward or rollback. An older backend may require email
verification for the named accounts, so retain an authorized legacy
administrator until hosted acceptance is complete.
