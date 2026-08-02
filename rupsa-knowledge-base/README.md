# Rupsa Knowledge Base for AWS Bedrock

This folder contains the source documents that should be uploaded to the Rupsa Sacco AWS Bedrock Knowledge Base. Upload them as Markdown or PDF files into the S3 bucket you connect to the Knowledge Base, then sync.

## Files

| File                           | Purpose                                                             |
| ------------------------------ | ------------------------------------------------------------------- |
| `01-organization-overview.md`  | About Rupsa Sacco, membership, eligibility, and governance.         |
| `02-savings-products.md`       | Savings, share capital, and fixed deposit accounts.                 |
| `03-loan-products.md`          | Loan types, eligibility, interest, limits, and repayment rules.     |
| `04-fees-and-charges.md`       | Registration fees, withdrawal fees, penalties, and service charges. |
| `05-security-and-fraud.md`     | Security architecture, RLS, audit logs, and fraud prevention.       |
| `06-chatbot-scope-and-faqs.md` | What Ask Rupsa can and cannot answer, plus common questions.        |

## How to use

1. Upload all `.md` files into an S3 bucket (e.g., `rupsa-sacco-knowledge-base/`).
2. In AWS Bedrock, create a Knowledge Base pointing at that S3 bucket.
3. Sync the Knowledge Base and copy the Knowledge Base ID.
4. Create a Guardrail in AWS Bedrock with the recommended policies below.
5. Publish the Guardrail version and copy the Guardrail ID + version.
6. Provide the IDs and AWS credentials to the Lovable app via the secure secrets form.

## Recommended Guardrail policies

### Denied topics

- Non-Rupsa financial advice (e.g., stock tips, crypto trading, personal tax planning).
- Disclosing information about other members.
- Instructions for bypassing SACCO security or fraud controls.

### PII filtering

- Block: email, phone, national ID, address, account numbers.
- Mask in output if the user explicitly asks for their own data (but the app already injects that via the database, so the bot should not need to repeat raw PII).

### Content filters

- Profanity: block.
- Hate speech, insults, sexual content: block.

## AWS credentials needed by the app

After setup, the app needs these values stored as secrets:

- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_REGION` (e.g., `us-east-1`)
- `BEDROCK_KB_ID`
- `BEDROCK_MODEL_ARN` (e.g., `arn:aws:bedrock:us-east-1::foundation-model/anthropic.claude-3-haiku-20240307-v1:0`)
- `BEDROCK_GUARDRAIL_ID`
- `BEDROCK_GUARDRAIL_VERSION` (usually `1` after first publish)
