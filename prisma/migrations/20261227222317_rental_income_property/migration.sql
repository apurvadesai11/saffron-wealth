-- AlterTable
ALTER TABLE "FinancialProfileIncome" ADD COLUMN     "propertyAccountId" TEXT;

-- CreateIndex
CREATE INDEX "FinancialProfileIncome_propertyAccountId_idx" ON "FinancialProfileIncome"("propertyAccountId");

-- AddForeignKey
ALTER TABLE "FinancialProfileIncome" ADD CONSTRAINT "FinancialProfileIncome_propertyAccountId_fkey" FOREIGN KEY ("propertyAccountId") REFERENCES "Account"("id") ON DELETE SET NULL ON UPDATE CASCADE;
