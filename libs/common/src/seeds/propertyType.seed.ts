import { connect, connection } from 'mongoose';
import { PropertyTypeSchema } from '../models/propertyType.schema';

const dataToSeed = [
  {
    name: 'Boat House',
    code: 'boatHouse',
    description: 'Boat House',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/BoatHouseIcon.svg',
  },
  {
    name: 'Villa',
    code: 'villa',
    description: 'Villa',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/VillaIcon.svg',
  },
  {
    name: 'Boutique Hotels',
    code: 'boutiqueHotels',
    description: 'Boutique Hotels',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009298.svg',
  },
  {
    name: 'Resort',
    code: 'resort',
    description: 'Resort',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009299.svg',
  },
  {
    name: 'Hotel',
    code: 'hotel',
    description: 'Hotel',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/hotel.svg',
  },
  {
    name: 'Apartment',
    code: 'apartment',
    description: 'Apartment',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/ApartmentIcon.svg',
  },
  {
    name: 'Lodge',
    code: 'lodge',
    description: 'Lodge',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/LodgeIcon.svg',
  },
  {
    name: 'Chalet',
    code: 'chalet',
    description: 'Chalet',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/ChaletIcon.svg',
  },
  {
    name: 'Dome',
    code: 'dome',
    description: 'Dome',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/DomeIcon.svg',
  },
  {
    name: 'Destination Wedding Venue',
    code: 'destinationWedding',
    description: 'Destination Wedding Venue',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame 1000009300.svg',
  },
  {
    name: 'Bread & Breakfast',
    code: 'breadBreakfast',
    description: 'Bread & Breakfast',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/bedAndBreakfast.svg',
  },
  {
    name: 'Tree House',
    code: 'treeHouse',
    description: 'Tree House',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/TreeHouseIcon.svg',
  },
  {
    name: 'Farm House',
    code: 'farmHouse',
    description: 'Farm House',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/FarmHouseIcon.svg',
  },
  {
    name: 'Hut',
    code: 'hut',
    description: 'Hut',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/HutIcon.svg',
  },
  {
    name: 'Campsite',
    code: 'campsite',
    description: 'Campsite',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/CampsuiteIcon.svg',
  },
  {
    name: 'House',
    code: 'house',
    description: 'House',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/HouseIcon.svg',
  },
  {
    name: 'Bungalow',
    code: 'bungalow',
    description: 'Bungalow',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/BungalowIcon.svg',
  },
  {
    name: 'Glamping',
    code: 'glamping',
    description: 'Glamping',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/GlampingIcon.svg',
  },
  {
    name: 'Cottage ',
    code: 'cottage',
    description: 'Cottage',
    imageUrl: 'https://homeyhuts-assets.s3.ap-south-1.amazonaws.com/Cottage.svg',
  },
  {
    name: 'Unique Stay',
    code: 'uniqueStay',
    description: 'Unique Stay',
    imageUrl: 'https://homeyhuts-assets.s3.ap-south-1.amazonaws.com/Unique+Stay.svg',
  },
  {
    name: 'Beach House',
    code: 'beachHouse',
    description: 'Beach House',
    imageUrl:
      'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/propertyTypeIcons/beachHouse.svg',
  },
];

async function seedPropertyTypes() {
  await connect('mongodb+srv://<user>:<password>@<host>/masters');

  const PropertyTypeModel = await connection.model('PropertyType', PropertyTypeSchema);

  try {
    await Promise.all(
      dataToSeed.map(async (item) => {
        const { code } = item;

        const existingItem = await PropertyTypeModel.findOne({ code });

        if (existingItem) {
          await PropertyTypeModel.updateOne({ _id: existingItem._id }, item);
        } else {
          await PropertyTypeModel.create(item);
        }
      }),
    );

    console.log('Property types seeded successfully');
  } catch (error) {
    console.error('Error seeding property types:', error);
  } finally {
    await connection.close();
  }
}

seedPropertyTypes();
