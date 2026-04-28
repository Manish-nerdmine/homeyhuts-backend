import { connect, connection } from 'mongoose';
import { PropertyUniqueSchema } from '../models';

const dataToSeed = [
  {
    name: 'Historical Landmarks',
    code: 'historicalLandmarks',
    description: 'Historical Landmarks',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (32).svg',
  },
  {
    name: 'Eco-Friendly',
    code: 'ecoFriendly',
    description: 'Eco-Friendly',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (29).svg',
  },
  {
    name: 'Wildlife Viewing',
    code: 'wildlifeViewing',
    description: 'Wildlife Viewing',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (33).svg',
  },
  {
    name: 'Artistic Decor',
    code: 'artisticDecor',
    description: 'Artistic Decor',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (30).svg',
  },
  {
    name: 'Peaceful Retreat',
    code: 'peacefulRetreat',
    description: 'Peaceful Retreat',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (26).svg',
  },
  {
    name: 'Surrounded by Nature',
    code: 'surroundedByNature',
    description: 'Surrounded by Nature',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (41).svg',
  },
  {
    name: 'Ocean Front',
    code: 'oceanfront',
    description: 'Ocean Front',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (22).svg',
  },
  {
    name: 'Historic Charm',
    code: 'historicCharm',
    description: 'Historic Charm',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (35).svg',
  },
  {
    name: 'Golf Course Access',
    code: 'golfCourseAccess',
    description: 'Golf Course Access',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (39).svg',
  },
  {
    name: 'Mountain View',
    code: 'mountainView',
    description: 'Mountain View',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (25).svg',
  },
  {
    name: 'Romantic Getaway',
    code: 'romanticGetaway',
    description: 'Romantic Getaway',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (37).svg',
  },
  {
    name: 'Business Traveler-Friendly',
    code: 'businessTravelerFriendly',
    description: 'Business Traveler-Friendly',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (36).svg',
  },
  {
    name: 'Photography-Friendly',
    code: 'photographyFriendly',
    description: 'Photography-Friendly',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (43).svg',
  },
  {
    name: 'Art Studio',
    code: 'artStudio',
    description: 'Art Studio',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (42).svg',
  },
  {
    name: 'City View',
    code: 'cityView',
    description: 'City View',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (24).svg',
  },
  {
    name: 'Family Friendly',
    code: 'familyFriendly',
    description: 'Family Friendly',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (27).svg',
  },
  {
    name: 'Glamping',
    code: 'glamping',
    description: 'Glamping',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (44).svg',
  },
  {
    name: 'Yoga/Meditation Space',
    code: 'YogaSpace',
    description: 'Yoga/Meditation Space',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (28).svg',
  },
  {
    name: 'Countryside Views',
    code: 'countrysideViews',
    description: 'Countryside Views',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (31).svg',
  },
  {
    name: 'Private Pool',
    code: 'privatePool',
    description: 'Private Pool',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (34).svg',
  },
  {
    name: 'Ocean Adventures',
    code: 'oceanAdventures',
    description: 'Ocean Adventures',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (45).svg',
  },
  {
    name: 'Vineyard Views',
    code: 'vineyardViews',
    description: 'Vineyard Views',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (40).svg',
  },
  {
    name: 'Adventure Base',
    code: 'adventureBase',
    description: 'Adventure Base',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (38).svg',
  },
  {
    name: 'Lake Front',
    code: 'lakefront',
    description: 'Lake Front',
    imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/property/Frame (23).svg',
  },
];

async function seedPropertyUnique() {
  await connect('mongodb+srv://<user>:<password>@<host>/masters');

  const PropertyUniqueModel = await connection.model(
    'PropertyUniqueDocumentType',
    PropertyUniqueSchema,
  );

  try {
    await Promise.all(
      dataToSeed.map(async (item) => {
        const { code } = item;

        const existingItem = await PropertyUniqueModel.findOne({ code });

        if (existingItem) {
          await PropertyUniqueModel.updateOne({ _id: existingItem._id }, item);
        } else {
          await PropertyUniqueModel.create(item);
        }
      }),
    );

    console.log('Property Unique seeded successfully');
  } catch (error) {
    console.error('Error seeding property Unique :', error);
  } finally {
    await connection.close();
  }
}

seedPropertyUnique();
