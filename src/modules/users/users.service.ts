import { Document, ObjectId } from "mongodb";
import { connectToDatabase } from "../../config/database";

const userProjection = {
  _id: 1,
  name: 1,
  email: 1,
  role: 1,
  status: 1,
  avatar: 1,
  image: 1,
  bloodGroup: 1,
  district: 1,
  upazila: 1,
  createdAt: 1,
  updatedAt: 1,
};

type UserDocument = Document & {
  _id: ObjectId;
  name?: string;
  email?: string;
  role?: string;
  status?: string;
  avatar?: string;
  image?: string;
  bloodGroup?: string;
  district?: string;
  upazila?: string;
  createdAt?: Date;
  updatedAt?: Date;
};

function toPublicUser(user: UserDocument) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    avatar: user.avatar,
    image: user.image,
    bloodGroup: user.bloodGroup,
    district: user.district,
    upazila: user.upazila,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function getUserById(id: string) {
  const database = await connectToDatabase();
  const user = await database
    .collection<UserDocument>("user")
    .findOne({ _id: new ObjectId(id) }, { projection: userProjection });

  return user ? toPublicUser(user) : null;
}

export async function updateUserProfile(
  id: string,
  updates: Record<string, string>,
) {
  const database = await connectToDatabase();
  await database
    .collection("user")
    .updateOne({ _id: new ObjectId(id) }, { $set: updates });
  return getUserById(id);
}

export async function listUsers(
  page: number,
  limit: number,
  status?: "active" | "blocked",
) {
  const database = await connectToDatabase();
  const filter = status ? { status } : {};
  const users = database.collection<UserDocument>("user");

  const [results, total] = await Promise.all([
    users
      .find(filter, { projection: userProjection })
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    users.countDocuments(filter),
  ]);

  return {
    data: results.map(toPublicUser),
    total,
    page,
    limit,
  };
}

export async function updateUserStatus(id: string, status: "active" | "blocked") {
  const database = await connectToDatabase();
  const result = await database
    .collection("user")
    .updateOne({ _id: new ObjectId(id) }, { $set: { status } });
  return result.matchedCount > 0;
}

export async function updateUserRole(
  id: string,
  role: "donor" | "volunteer" | "admin",
) {
  const database = await connectToDatabase();
  const result = await database
    .collection("user")
    .updateOne({ _id: new ObjectId(id) }, { $set: { role } });
  return result.matchedCount > 0;
}
