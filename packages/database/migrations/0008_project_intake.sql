-- Project credentials already include their own intake API key and signing secret.
ALTER TABLE "org" DROP COLUMN "intake";
