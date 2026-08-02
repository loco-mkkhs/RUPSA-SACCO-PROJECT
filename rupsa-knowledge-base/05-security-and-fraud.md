# Rupsa Sacco Security and Fraud Prevention

## Security architecture

Rupsa Sacco's digital platform uses multiple layers of security to protect member data and transactions:

- **Authentication**: Members and staff sign in with email and password. Multi-factor authentication (MFA) is available for extra protection.
- **Role-based access**: Members can only see their own data. Staff can access member data needed for operations. Admins can manage users, roles, audit logs, and reports.
- **Row-level security (RLS)**: Database policies ensure each user can only read or modify rows they are authorized to access.
- **Encrypted storage**: Passwords and sensitive credentials are stored securely. AWS credentials and API keys remain on the server and are never sent to the browser.
- **Audit logging**: Every significant action (login, transaction, loan decision, role change, chatbot query) is recorded in the audit log with the actor, timestamp, and action details.

## Fraud prevention

The system monitors for suspicious activity and creates fraud flags when anomalies are detected. Examples include:

- Large withdrawals above a configured threshold.
- Multiple failed login attempts in a short period.
- Transactions outside normal operating hours.
- Loan decisions that deviate from normal patterns.
- Staff actions that are not supported by the member's account history.

## How fraud flags are handled

- Fraud flags are reviewed by an admin or designated staff member.
- The reviewer can mark a flag as resolved after investigation.
- If fraud is confirmed, the account may be frozen, the transaction reversed, and law enforcement contacted if needed.

## Member protection

- Members should keep their passwords secret and enable MFA.
- Members should report lost devices, suspicious transactions, or unauthorized access immediately.
- The Sacco will never ask for a password via email, phone, or chatbot.
- The chatbot will not disclose another member's data or perform transactions.

## Chatbot guardrails

The Ask Rupsa chatbot is protected by AWS Bedrock Guardrails:

- It will not answer questions outside Rupsa Sacco policies and services.
- It will not provide investment, tax, or external financial advice.
- It will not reveal personal information about other members.
- It will not help bypass security controls or commit fraud.
- It will refuse profanity, hate speech, and harmful requests.
- It can answer questions about products, fees, eligibility, and the member's own account status when the data is injected by the server from the database.

## Reporting fraud

Members can report suspected fraud through:

- The office during business hours.
- The digital platform support channel.
- Staff or admin users who can escalate the report and create a fraud flag.

## Audit and compliance

The audit log is tamper-evident: actions are recorded by the system and cannot be deleted by staff or admins. Audit logs are reviewed regularly for compliance and security investigations.
