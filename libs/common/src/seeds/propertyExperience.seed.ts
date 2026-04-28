import { connect, connection } from 'mongoose';
import { PropertyExperienceSchema } from '../models/propertyExperience.schema';

const dataToSeed = [
    {
        name: "Yoga & Meditation",
        code: "yoga&Meditation",
        description: " Yoga & Meditation",
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/Yoga%20&%20Med.svg'
    }, 
    {
        name: "Therapeutic Massage ", 
        code: "therapeuticMassage ", 
        description: 'Therapeutic Massage',
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/theorical%20B.svg'
    },
    {
        name: "Cooking Classes",
        code: 'cookingClasses', 
        description: 'Cooking Classes',
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/cooking.svg'
    },
    {
        name: 'Photography Walks', 
        code: 'photographyWalks ',
        descriptopn: 'Photography Walks ',
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/photoGraph.svg'
    }, 
    {
        name: 'Art Workshops',
        code: 'artWorkshops',
        description: 'Art Workshops', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/Arts.svg'
    },
    {
        name: 'Jungle Safari ', 
        code: 'jungleSafari',
        description: 'Jungle Safari',
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/jungle-safari.svg'
    },
    {
        name: 'Bird Watching',
        code: 'birdWatching',
        description: 'Bird Watching', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/Bird%20Watching.png'
    },
    {
        name: 'Organic Farming', 
        code: 'organicFarming ',
        description: 'Organic Farming ',
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/organic-farming.svg'
    },
    {
        name: 'Pottery Making ',
        code: 'potteryMaking ',
        description: 'Pottery Making',
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/port.svg'
    },
    {
        name: 'Cycling Tours',
        code: 'cyclingTours ',
        description: 'Cycling Tours ',
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/cycle.svg'
    },
    {
        name: 'Local Guides ', 
        code: 'localGuides ',
        description: 'Local Guides ', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/local-guide.svg'
    },
    {
        name: 'Village Tours ', 
        code: 'villageTours  ',
        description: 'Village Tours ', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/village.svg'
    },
    {
        name: 'Hot Air Balloon', 
        code: 'hotAirBalloon  ',
        description: 'Hot Air Balloon ', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/hot-ballon.svg'
    },
    {
        name: 'Paragliding ', 
        code: 'paragliding ',
        description: 'Paragliding', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/paragliding.svg'
    },
    {
        name: 'Off-Road Adventures ', 
        code: 'offRoadAdventures ',
        description: 'Off-Road Adventures', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/off-Roads-Side.svg'
    },
    {
        name: ' Cultural Experiences ', 
        code: ' culturalExperiences ',
        description: ' Cultural Experiences', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/culture-experence.svg'
    },
    {
        name: 'Ayurvedic Treatments ', 
        code: 'ayurvedicTreatments  ',
        description: 'Local Guides ', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/Ayrudick.svg'
    },
    {
        name: 'Heritage Tours ', 
        code: 'heritageTours ',
        description: 'Heritage Tours ', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/haritage-tower.svg'
    },
    {
        name: 'Star Gazing ', 
        code: 'starGazing  ',
        description: 'Star Gazing', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/sky-gazing.svg'
    },
    {
        name: 'Temple Visits  ', 
        code: 'templeVisits   ',
        description: 'Temple Visits', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/temple.svg'
    },
    {
        name: 'River Rafting  ', 
        code: 'riverRafting   ',
        description: 'River Rafting ', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/River-boat.svg'
    },
    {
        name: 'Music & Bonfire ', 
        code: 'music&bonfire    ',
        description: 'Music & Bonfire ', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/Music-Fire.svg'
    },
    {
        name: 'Tea Plantation ', 
        code: 'teaPlantation    ',
        description: 'Tea Plantation', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/tea-plantarion.svg'
    },
    {
        name: 'Trekking Trails ', 
        code: 'trekkingTrails    ',
        description: 'Trekking Trails ', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/traking.svg'
    },
    {
        name: 'Water Activities   ', 
        code: 'waterActivities    ',
        description: 'Water Activities ', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/water%20Activity.svg'
    },
    {
        name: ' Traditional Weaving', 
        code: ' traditionalWeaving',
        description: ' Traditional Weaving ', 
        imageUrl: 'https://bucket-fbxk91.s3.ap-south-1.amazonaws.com/propertyExperience/experence-type-iamge/tradition-wed.svg'
    }
];

async function seedPropertyExperience() {
    await connect('mongodb+srv://<user>:<password>@<host>/masters');
  
    const PropertyTypeModel = await connection.model('PropertyExperience', PropertyExperienceSchema);
  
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
  
      console.log('Property Experience seeded successfully');
    } catch (error) {
      console.error('Error seeding property Experience:', error);
    } finally {
      await connection.close();
    }
  }

seedPropertyExperience()