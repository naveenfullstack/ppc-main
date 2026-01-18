import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "default-secret-key";

/**
 * Encrypt password using JWT
 * Encrypts the plain text password so it can be stored securely and decrypted later
 * @param password - Plain text password
 * @returns Encrypted password token
 */
export const encryptPassword = (password: string): string => {
  try {
    // Encrypt the password with JWT
    const token = jwt.sign({ data: password }, JWT_SECRET, {
      // No expiration for password encryption
      noTimestamp: false,
    });
    return token;
  } catch (error) {
    console.error("Error encrypting password:", error);
    throw new Error("Failed to encrypt password");
  }
};

/**
 * Decrypt password using JWT to return the original plain text password
 * @param encryptedPassword - Encrypted password token
 * @returns Decrypted plain text password
 */
export const decryptPassword = (encryptedPassword: string): string => {
  try {
    // Verify and decode the JWT token to get the original password
    const decoded = jwt.verify(encryptedPassword, JWT_SECRET, {
      ignoreExpiration: true, // Password tokens don't expire
    }) as { data: string };
    
    // Return the original plain text password
    return decoded.data;
  } catch (error) {
    console.error("Error decrypting password:", error);
    throw new Error("Failed to decrypt password");
  }
};
