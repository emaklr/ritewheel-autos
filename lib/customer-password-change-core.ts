export interface CustomerPasswordChangeTransaction {
  customerAccount: {
    updateMany(args: {
      where: { id: string; status: "ACTIVE"; emailVerifiedAt: { not: null } };
      data: { passwordHash: string; passwordChangedAt: Date };
    }): Promise<{ count: number }>;
  };
  customerSession: {
    deleteMany(args: { where: { customerAccountId: string } }): Promise<{ count: number }>;
  };
  customerAuthToken: {
    updateMany(args: {
      where: { customerAccountId: string; purpose: "PASSWORD_RESET"; consumedAt: null };
      data: { consumedAt: Date };
    }): Promise<{ count: number }>;
  };
}

/** Change the password and revoke sessions/reset tokens as one transaction. */
export async function changeCustomerPasswordAtomically(
  tx: CustomerPasswordChangeTransaction,
  input: { customerAccountId: string; passwordHash: string; now: Date },
): Promise<boolean> {
  const changed = await tx.customerAccount.updateMany({
    where: { id: input.customerAccountId, status: "ACTIVE", emailVerifiedAt: { not: null } },
    data: { passwordHash: input.passwordHash, passwordChangedAt: input.now },
  });
  if (changed.count !== 1) return false;

  await tx.customerSession.deleteMany({ where: { customerAccountId: input.customerAccountId } });
  await tx.customerAuthToken.updateMany({
    where: { customerAccountId: input.customerAccountId, purpose: "PASSWORD_RESET", consumedAt: null },
    data: { consumedAt: input.now },
  });
  return true;
}
